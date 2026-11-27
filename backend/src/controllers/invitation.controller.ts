import { Request, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { AttemptStatus } from '@talento/shared';

const createInvitationSchema = z.object({
  assessmentId: z.string().uuid(),
  candidateEmail: z.string().email(),
  candidateFirstName: z.string().min(1, 'First name is required'),
  candidateLastName: z.string().min(1, 'Last name is required'),
  candidatePhone: z.string().optional(),
  expiresInDays: z.number().int().min(1).max(90).default(7),
  maxAttempts: z.number().int().min(1).max(5).default(1),
});

// Helper to generate human-readable access code: TAL-XXXX-XXXX
function generateAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part1 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  const part2 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `TAL-${part1}-${part2}`;
}

// 1. Create Candidate Invitation
export async function createInvitation(req: Request, res: Response): Promise<void> {
  const parseResult = createInvitationSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const {
    assessmentId,
    candidateEmail,
    candidateFirstName,
    candidateLastName,
    candidatePhone,
    expiresInDays,
    maxAttempts,
  } = parseResult.data;

  const orgId = req.user?.organizationId;

  // Verify assessment exists and belongs to organization
  const assessment = await prisma.assessment.findFirst({
    where: { id: assessmentId, organizationId: orgId || undefined },
  });

  if (!assessment) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  // Find or create Candidate record in PostgreSQL
  const candidate = await prisma.candidate.upsert({
    where: { email: candidateEmail.toLowerCase() },
    update: {
      firstName: candidateFirstName,
      lastName: candidateLastName,
      phone: candidatePhone || undefined,
    },
    create: {
      email: candidateEmail.toLowerCase(),
      firstName: candidateFirstName,
      lastName: candidateLastName,
      phone: candidatePhone || null,
    },
  });

  // Generate secure token and unique access code
  const inviteToken = crypto.randomBytes(24).toString('hex');
  let accessCode = generateAccessCode();

  // Ensure accessCode uniqueness
  let collisionCheck = await prisma.assessmentInvitation.findUnique({ where: { accessCode } });
  while (collisionCheck) {
    accessCode = generateAccessCode();
    collisionCheck = await prisma.assessmentInvitation.findUnique({ where: { accessCode } });
  }

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + expiresInDays);

  const invitation = await prisma.assessmentInvitation.create({
    data: {
      assessmentId,
      candidateId: candidate.id,
      inviteToken,
      accessCode,
      expiresAt,
      maxAttempts,
      attemptsUsed: 0,
      status: AttemptStatus.INVITED,
    },
    include: {
      candidate: true,
      assessment: {
        select: {
          id: true,
          title: true,
          role: true,
          durationMinutes: true,
          totalRounds: true,
        },
      },
    },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      organizationId: orgId!,
      userId: req.user?.userId,
      action: 'INVITATION_GENERATED',
      resourceType: 'AssessmentInvitation',
      resourceId: invitation.id,
      details: { candidateEmail, accessCode, expiresInDays, maxAttempts },
    },
  });

  sendSuccess(
    res,
    {
      ...invitation,
      invitationUrl: `/invite/${inviteToken}`,
    },
    201
  );
}

// 2. List Invitations for an Assessment
export async function listAssessmentInvitations(req: Request, res: Response): Promise<void> {
  const assessmentId = req.params.assessmentId as string;
  const orgId = req.user?.organizationId;

  const assessment = await prisma.assessment.findFirst({
    where: { id: assessmentId, organizationId: orgId || undefined },
  });

  if (!assessment) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  const invitations = await prisma.assessmentInvitation.findMany({
    where: { assessmentId },
    orderBy: { invitedAt: 'desc' },
    include: {
      candidate: true,
      attempts: {
        select: {
          id: true,
          attemptNumber: true,
          status: true,
          startedAt: true,
          submittedAt: true,
          totalScore: true,
          passingStatus: true,
          proctoringFlagsCount: true,
        },
      },
    },
  });

  sendSuccess(res, invitations);
}

// 3. Revoke an Invitation
export async function revokeInvitation(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const orgId = req.user?.organizationId;

  const invitation = await prisma.assessmentInvitation.findUnique({
    where: { id },
    include: { assessment: true },
  });

  if (!invitation || (orgId && invitation.assessment.organizationId !== orgId)) {
    sendError(res, 'Invitation not found', 404);
    return;
  }

  const updated = await prisma.assessmentInvitation.update({
    where: { id },
    data: { status: AttemptStatus.REVOKED },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: orgId || invitation.assessment.organizationId,
      userId: req.user?.userId,
      action: 'INVITATION_REVOKED',
      resourceType: 'AssessmentInvitation',
      resourceId: id,
    },
  });

  sendSuccess(res, updated);
}

// 4. Public Verify Invitation (Accessed by Candidates)
export async function verifyInvitation(req: Request, res: Response): Promise<void> {
  const { inviteToken, accessCode } = req.body;

  if (!inviteToken && !accessCode) {
    sendError(res, 'Invitation token or access code is required.', 400);
    return;
  }

  const invitation = await prisma.assessmentInvitation.findFirst({
    where: inviteToken
      ? { inviteToken: inviteToken.trim() }
      : { accessCode: (accessCode as string).trim().toUpperCase() },
    include: {
      candidate: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      assessment: {
        include: {
          organization: {
            select: { name: true, domain: true },
          },
          rounds: {
            orderBy: { roundOrder: 'asc' },
            select: {
              id: true,
              roundOrder: true,
              roundType: true,
              title: true,
              description: true,
              timerMinutes: true,
              questionCount: true,
              allowedAnswerModes: true,
            },
          },
        },
      },
    },
  });

  if (!invitation) {
    sendError(res, 'Invalid invitation token or access code. Please check and try again.', 404);
    return;
  }

  // Check revocation
  if (invitation.status === AttemptStatus.REVOKED) {
    sendError(res, 'This assessment invitation has been revoked by the recruiting organization.', 403);
    return;
  }

  // Check expiration
  if (new Date() > new Date(invitation.expiresAt)) {
    await prisma.assessmentInvitation.update({
      where: { id: invitation.id },
      data: { status: AttemptStatus.EXPIRED },
    });
    sendError(res, 'This invitation has expired. Please contact the recruiter for a new link.', 410);
    return;
  }

  // Check attempt limits
  if (invitation.attemptsUsed >= invitation.maxAttempts) {
    sendError(
      res,
      `Maximum allowed interview attempts (${invitation.maxAttempts}) have already been used for this invitation.`,
      403
    );
    return;
  }

  sendSuccess(res, {
    invitationId: invitation.id,
    inviteToken: invitation.inviteToken,
    accessCode: invitation.accessCode,
    expiresAt: invitation.expiresAt,
    maxAttempts: invitation.maxAttempts,
    attemptsUsed: invitation.attemptsUsed,
    candidate: invitation.candidate,
    assessment: {
      id: invitation.assessment.id,
      title: invitation.assessment.title,
      role: invitation.assessment.role,
      topic: invitation.assessment.topic,
      durationMinutes: invitation.assessment.durationMinutes,
      totalRounds: invitation.assessment.totalRounds,
      organizationName: invitation.assessment.organization.name,
      rounds: invitation.assessment.rounds,
    },
  });
}
