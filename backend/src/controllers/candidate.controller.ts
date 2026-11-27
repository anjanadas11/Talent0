import { Request, Response } from 'express';
import { prisma } from '../database/prisma';
import { sendSuccess, sendError } from '../utils/response';

export async function listCandidates(req: Request, res: Response): Promise<void> {
  const { search, page = '1', limit = '10' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const whereClause: Record<string, unknown> = {};

  if (search && typeof search === 'string') {
    whereClause.OR = [
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [total, candidates] = await Promise.all([
    prisma.candidate.count({ where: whereClause }),
    prisma.candidate.findMany({
      where: whereClause,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        invitations: {
          select: {
            id: true,
            status: true,
            invitedAt: true,
            assessment: { select: { id: true, title: true, role: true } },
          },
        },
        attempts: {
          select: {
            id: true,
            status: true,
            totalScore: true,
            passingStatus: true,
            startedAt: true,
            submittedAt: true,
            proctoringFlagsCount: true,
          },
          orderBy: { startedAt: 'desc' },
        },
      },
    }),
  ]);

  // Aggregate stats per candidate
  const formattedCandidates = candidates.map((c) => {
    const scores = c.attempts
      .map((a) => a.totalScore)
      .filter((s): s is number => s !== null && s !== undefined);
    const avgScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null;

    return {
      id: c.id,
      firstName: c.firstName,
      lastName: c.lastName,
      email: c.email,
      phone: c.phone,
      parsedSkills: c.parsedSkills,
      experienceYears: c.experienceYears,
      totalInvitations: c.invitations.length,
      totalAttempts: c.attempts.length,
      latestAssessment: c.invitations[0]?.assessment?.title || 'None',
      averageScore: avgScore !== null ? Math.round(avgScore * 10) / 10 : null,
      createdAt: c.createdAt,
    };
  });

  sendSuccess(res, formattedCandidates, 200, {
    page: pageNum,
    limit: limitNum,
    total,
    totalPages: Math.ceil(total / limitNum),
  });
}

export async function getCandidateById(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;

  const candidate = await prisma.candidate.findUnique({
    where: { id },
    include: {
      invitations: {
        include: {
          assessment: {
            select: { id: true, title: true, role: true, topic: true, difficulty: true },
          },
        },
        orderBy: { invitedAt: 'desc' },
      },
      attempts: {
        include: {
          assessment: { select: { id: true, title: true, role: true } },
          evaluationResults: {
            include: { competencyScores: true },
          },
          proctoringEvents: {
            take: 10,
            orderBy: { timestamp: 'desc' },
          },
        },
        orderBy: { startedAt: 'desc' },
      },
      recruiterNotes: {
        include: {
          recruiter: {
            include: { user: { select: { firstName: true, lastName: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!candidate) {
    sendError(res, 'Candidate not found', 404);
    return;
  }

  sendSuccess(res, candidate);
}

/**
 * GDPR Data Portability: Export complete candidate records in structured JSON
 */
export async function exportCandidateData(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;

  const candidate = await prisma.candidate.findUnique({
    where: { id },
    include: {
      invitations: {
        include: {
          assessment: { select: { id: true, title: true, role: true } },
        },
      },
      attempts: {
        include: {
          sessions: { include: { answers: true } },
          evaluationResults: true,
          proctoringEvents: true,
        },
      },
      consents: true,
      recruiterNotes: true,
    },
  });

  if (!candidate) {
    sendError(res, 'Candidate not found', 404);
    return;
  }

  // Audit export action
  await prisma.auditLog.create({
    data: {
      userId: (req as any).user?.userId || null,
      organizationId: (req as any).user?.organizationId || null,
      action: 'CANDIDATE_DATA_EXPORTED',
      resourceType: 'Candidate',
      resourceId: candidate.id,
      details: { candidateEmail: candidate.email, exportedAt: new Date().toISOString() },
    },
  });

  sendSuccess(res, {
    exportDate: new Date().toISOString(),
    complianceStandard: 'GDPR / CCPA Data Portability',
    candidateProfile: {
      id: candidate.id,
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      email: candidate.email,
      phone: candidate.phone,
      parsedSkills: candidate.parsedSkills,
      experienceYears: candidate.experienceYears,
      education: candidate.education,
      createdAt: candidate.createdAt,
    },
    invitations: candidate.invitations,
    attempts: candidate.attempts,
    consents: candidate.consents,
  });
}

/**
 * GDPR Right to be Forgotten: Permanently erase or anonymize candidate PII
 */
export async function deleteCandidateData(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;

  const candidate = await prisma.candidate.findUnique({ where: { id } });
  if (!candidate) {
    sendError(res, 'Candidate not found', 404);
    return;
  }

  // Cascade delete or anonymize
  await prisma.auditLog.create({
    data: {
      userId: (req as any).user?.userId || null,
      organizationId: (req as any).user?.organizationId || null,
      action: 'CANDIDATE_DATA_DELETED_GDPR',
      resourceType: 'Candidate',
      resourceId: candidate.id,
      details: { anonymizedEmailHash: `purged-${Date.now()}`, purgedAt: new Date().toISOString() },
    },
  });

  await prisma.candidate.delete({ where: { id } });

  sendSuccess(res, {
    message: 'Candidate data successfully erased in compliance with GDPR / CCPA right-to-be-forgotten requirements.',
    candidateId: id,
    purgedAt: new Date().toISOString(),
  });
}
