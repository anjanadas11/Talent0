import { Request, Response } from 'express';
import { evaluationEngineService } from '../services/evaluationEngine.service';
import { recruiterDecisionService } from '../services/recruiterDecision.service';
import { candidateReportService } from '../services/candidateReport.service';
import { prisma } from '../database/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { UserRole, RecruiterDecision } from '@talento/shared';

/**
 * Tenant isolation check helper
 */
async function verifyAttemptTenantAccess(attemptId: string, user: any) {
  const attempt = await prisma.candidateAttempt.findUnique({
    where: { id: attemptId },
    include: { assessment: true, candidate: true },
  });

  if (!attempt) {
    const notFound = new Error(`CandidateAttempt ${attemptId} not found`);
    (notFound as any).statusCode = 404;
    throw notFound;
  }

  if (
    user.role !== UserRole.ADMIN &&
    user.organizationId &&
    attempt.assessment.organizationId !== user.organizationId
  ) {
    const forbidden = new Error('Access denied: Candidate attempt belongs to another organization');
    (forbidden as any).statusCode = 403;
    throw forbidden;
  }

  return attempt;
}

/**
 * 1. Trigger AI Evaluation for a Specific Round
 * POST /api/v1/evaluations/attempt/:attemptId/round/:roundId
 */
export async function evaluateRound(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const roundId = req.params.roundId as string;
  const user = (req as any).user;
  const { forceRerun, provider } = req.body || {};

  try {
    await verifyAttemptTenantAccess(attemptId, user);
    const evaluation = await evaluationEngineService.evaluateRound(attemptId, roundId, {
      forceRerun: Boolean(forceRerun),
      provider,
    });
    sendSuccess(res, evaluation, 200);
  } catch (err: any) {
    const status = err.statusCode || 400;
    sendError(res, err?.message || 'Failed to evaluate round answers', status);
  }
}

/**
 * 2. Aggregate Multi-Round Candidate Intelligence Profile
 * POST /api/v1/evaluations/attempt/:attemptId/aggregate
 */
export async function aggregateProfile(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;

  try {
    await verifyAttemptTenantAccess(attemptId, user);
    const profile = await evaluationEngineService.aggregateIntelligenceProfile(attemptId);
    sendSuccess(res, profile, 200);
  } catch (err: any) {
    const status = err.statusCode || 400;
    sendError(res, err?.message || 'Failed to aggregate candidate intelligence profile', status);
  }
}

/**
 * 3. Get Candidate Intelligence Profile
 * GET /api/v1/evaluations/attempt/:attemptId/profile
 */
export async function getProfile(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;

  try {
    await verifyAttemptTenantAccess(attemptId, user);
    const profile = await evaluationEngineService.getProfile(attemptId);
    sendSuccess(res, profile, 200);
  } catch (err: any) {
    const status = err.statusCode || 400;
    sendError(res, err?.message || 'Failed to retrieve candidate intelligence profile', status);
  }
}

/**
 * 4. Get Evidence Explorer Data (Multi-Modal Answers, Transcripts, Code, Raster, Rubrics)
 * GET /api/v1/evaluations/attempt/:attemptId/evidence
 */
export async function getEvidenceExplorer(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;

  try {
    await verifyAttemptTenantAccess(attemptId, user);
    const evidence = await evaluationEngineService.getEvidenceExplorer(attemptId);
    sendSuccess(res, evidence, 200);
  } catch (err: any) {
    const status = err.statusCode || 400;
    sendError(res, err?.message || 'Failed to retrieve interview evidence', status);
  }
}

/**
 * 5. Record Human-Controlled Recruiter Hiring Decision
 * POST /api/v1/evaluations/attempt/:attemptId/decision
 */
export async function recordDecision(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;
  const { decision, justification } = req.body || {};

  if (!decision || !Object.values(RecruiterDecision).includes(decision)) {
    sendError(
      res,
      `Invalid decision value. Must be one of: ${Object.values(RecruiterDecision).join(', ')}`,
      422
    );
    return;
  }

  if (!justification || typeof justification !== 'string' || justification.trim().length < 10) {
    sendError(
      res,
      'Mandatory decision justification required: Must provide substantive human reasoning (min 10 characters)',
      422
    );
    return;
  }

  try {
    const attempt = await verifyAttemptTenantAccess(attemptId, user);
    const result = await recruiterDecisionService.recordDecision({
      attemptId,
      recruiterUserId: user.userId,
      organizationId: attempt.assessment.organizationId,
      decision,
      justification: justification.trim(),
    });
    sendSuccess(res, result, 201);
  } catch (err: any) {
    const status = err.statusCode || 400;
    sendError(res, err?.message || 'Failed to record hiring decision', status);
  }
}

/**
 * 6. Override Competency Score with Audit Trail
 * POST /api/v1/evaluations/attempt/:attemptId/override
 */
export async function overrideScore(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;
  const { competencyScoreId, newScore, justification } = req.body || {};

  if (!competencyScoreId) {
    sendError(res, 'competencyScoreId is required', 422);
    return;
  }

  if (typeof newScore !== 'number' || newScore < 0 || newScore > 100) {
    sendError(res, 'newScore must be a number between 0 and 100', 422);
    return;
  }

  if (!justification || typeof justification !== 'string' || justification.trim().length < 10) {
    sendError(
      res,
      'Mandatory override justification required: Must provide substantive reason for modifying AI score (min 10 characters)',
      422
    );
    return;
  }

  try {
    const attempt = await verifyAttemptTenantAccess(attemptId, user);
    const result = await recruiterDecisionService.overrideCompetencyScore({
      attemptId,
      competencyScoreId,
      newScore,
      justification: justification.trim(),
      recruiterUserId: user.userId,
      organizationId: attempt.assessment.organizationId,
    });
    sendSuccess(res, result, 200);
  } catch (err: any) {
    const status = err.statusCode || 400;
    sendError(res, err?.message || 'Failed to override competency score', status);
  }
}

/**
 * 7. Get Decision Version History
 * GET /api/v1/evaluations/attempt/:attemptId/decisions
 */
export async function getDecisionHistory(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;

  try {
    const attempt = await verifyAttemptTenantAccess(attemptId, user);
    const decisions = await recruiterDecisionService.getDecisionHistory(
      attemptId,
      attempt.assessment.organizationId
    );
    sendSuccess(res, decisions, 200);
  } catch (err: any) {
    const status = err.statusCode || 400;
    sendError(res, err?.message || 'Failed to fetch decision history', status);
  }
}

/**
 * 8. Download Executive Candidate Report PDF
 * GET /api/v1/evaluations/attempt/:attemptId/pdf
 */
export async function downloadExecutiveReportPdf(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;

  try {
    const attempt = await verifyAttemptTenantAccess(attemptId, user);
    const pdfBuffer = await candidateReportService.generateExecutiveReportPdf(attemptId, {
      requestUser: user,
    });

    const candidateName = attempt.candidate?.firstName
      ? `${attempt.candidate.firstName}_${attempt.candidate.lastName}`.replace(/[^a-zA-Z0-9_-]/g, '_')
      : attemptId;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Talento-Report-${candidateName}.pdf"`
    );
    res.setHeader('Content-Length', pdfBuffer.length);
    res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

    res.status(200).send(pdfBuffer);
  } catch (err: any) {
    const status = err.statusCode || 400;
    sendError(res, err?.message || 'Failed to generate candidate report PDF', status);
  }
}
