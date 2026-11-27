import { Request, Response } from 'express';
import { roundOrchestrationService } from '../services/roundOrchestration.service';
import { prisma } from '../database/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { UserRole, RoundState } from '@talento/shared';

/**
 * 1. Get Candidate Round Progression Roadmap
 */
export async function getProgression(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;

  try {
    const progression = await roundOrchestrationService.getCandidateProgression(
      attemptId,
      user.role as UserRole,
      user.role === UserRole.CANDIDATE ? undefined : user.organizationId,
      user.email
    );
    sendSuccess(res, progression, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to fetch round progression', 400);
  }
}

/**
 * 2. Start a Round (Validates State Machine)
 */
export async function startRound(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;
  const { roundId } = req.body;

  if (!roundId) {
    sendError(res, 'roundId is required', 422);
    return;
  }

  try {
    const result = await roundOrchestrationService.startRound(attemptId, roundId, user);
    sendSuccess(res, result, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to start round', 400);
  }
}

/**
 * 3. Evaluate and Complete Round
 */
export async function evaluateAndCompleteRound(req: Request, res: Response): Promise<void> {
  const sessionId = req.params.sessionId as string;
  const { forceScore, evaluatorNotes } = req.body;

  try {
    const result = await roundOrchestrationService.evaluateAndCompleteRound({
      sessionId,
      forceScore: typeof forceScore === 'number' ? forceScore : undefined,
      evaluatorNotes,
    });
    sendSuccess(res, result, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to evaluate round', 400);
  }
}

/**
 * 4. Recruiter Manual Override with Mandatory Reason and Audit Logging
 */
export async function recruiterOverride(req: Request, res: Response): Promise<void> {
  const { attemptId, roundId } = req.params;
  const user = (req as any).user;
  const { decision, reason, adjustedScore } = req.body;

  if (!decision || !reason) {
    sendError(res, 'Both decision and a non-empty justification reason are required', 422);
    return;
  }

  try {
    const updated = await roundOrchestrationService.recruiterOverrideRound(attemptId as string, roundId as string, {
      decision,
      reason,
      recruiterUserId: user.userId,
      adjustedScore: typeof adjustedScore === 'number' ? adjustedScore : undefined,
      organizationId: user.organizationId,
    });
    sendSuccess(res, updated, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to process override', 400);
  }
}

/**
 * 4.1 Resolve Pending Review (Approve or Reject)
 */
export async function resolveReview(req: Request, res: Response): Promise<void> {
  const { attemptId, roundId } = req.params;
  const user = (req as any).user;
  const { decision, notes, adjustedScore } = req.body;

  if (!decision || (decision !== 'APPROVE' && decision !== 'REJECT')) {
    sendError(res, 'decision must be either APPROVE or REJECT', 422);
    return;
  }

  try {
    const resolved = await roundOrchestrationService.resolveReview(attemptId as string, roundId as string, {
      decision,
      notes,
      recruiterUserId: user.userId,
      adjustedScore: typeof adjustedScore === 'number' ? adjustedScore : undefined,
      organizationId: user.organizationId,
    });
    sendSuccess(res, resolved, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to resolve review', 400);
  }
}

/**
 * 5. Get Rounds Pending Recruiter Review
 */
export async function getPendingReviews(req: Request, res: Response): Promise<void> {
  const user = (req as any).user;

  try {
    const pending = await prisma.candidateRoundStatus.findMany({
      where: {
        status: RoundState.UNDER_REVIEW,
        round: {
          assessment: {
            organizationId: user.organizationId,
          },
        },
      },
      include: {
        round: true,
        attempt: {
          include: {
            candidate: true,
            assessment: {
              select: { id: true, title: true, role: true },
            },
          },
        },
      },
      orderBy: { submittedAt: 'asc' },
    });

    sendSuccess(res, pending, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to retrieve pending reviews', 400);
  }
}

/**
 * 6. Get Candidate Complete Assessment History (Cross-Attempt & Cross-Assessment with Org Isolation)
 */
export async function getCandidateHistory(req: Request, res: Response): Promise<void> {
  const candidateId = req.params.candidateId as string;
  const user = (req as any).user;

  try {
    // Verify candidate exists
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
    });

    if (!candidate) {
      sendError(res, 'Candidate not found', 404);
      return;
    }

    // Retrieve attempts strictly belonging to user's organization
    const attempts = await prisma.candidateAttempt.findMany({
      where: {
        candidateId,
        assessment: {
          organizationId: user.organizationId,
        },
      },
      include: {
        assessment: {
          select: { id: true, title: true, role: true, version: true, organizationId: true },
        },
        roundStatuses: {
          include: {
            round: { select: { id: true, title: true, roundType: true, passingScore: true } },
            overriddenBy: { select: { firstName: true, lastName: true, email: true } },
          },
          orderBy: { roundOrder: 'asc' },
        },
      },
      orderBy: { startedAt: 'desc' },
    });

    // Retrieve questions presented across attempts in user's organization
    const questionsPresented = await prisma.questionHistory.findMany({
      where: {
        candidateId,
        round: {
          assessment: {
            organizationId: user.organizationId,
          },
        },
      },
      include: {
        question: {
          select: { id: true, questionText: true, topic: true, skill: true, difficulty: true },
        },
        round: {
          select: { id: true, title: true, assessment: { select: { id: true, title: true } } },
        },
      },
      orderBy: { askedAt: 'desc' },
    });

    sendSuccess(
      res,
      {
        candidate: {
          id: candidate.id,
          firstName: candidate.firstName,
          lastName: candidate.lastName,
          email: candidate.email,
        },
        attempts,
        questionsPresented,
      },
      200
    );
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to retrieve candidate history', 400);
  }
}
