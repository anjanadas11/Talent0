import { Request, Response } from 'express';
import { proctoringService } from '../services/proctoring.service';
import { sendSuccess, sendError } from '../utils/response';
import { IncidentType, IncidentSeverity } from '@talento/shared';

/**
 * 1. Record a Proctoring Incident Event
 */
export async function recordIncident(req: Request, res: Response): Promise<void> {
  const sessionId = req.params.sessionId as string;
  const user = (req as any).user;
  const { eventType, durationMs, severity, clientTimestamp, idempotencyKey, metadata, evidenceSnapshotBase64 } = req.body;

  if (!sessionId) {
    sendError(res, 'sessionId parameter is required', 422);
    return;
  }

  if (!eventType || !Object.values(IncidentType).includes(eventType)) {
    sendError(res, `Invalid eventType. Must be one of: ${Object.values(IncidentType).join(', ')}`, 422);
    return;
  }

  if (severity && !Object.values(IncidentSeverity).includes(severity)) {
    sendError(res, `Invalid severity. Must be one of: ${Object.values(IncidentSeverity).join(', ')}`, 422);
    return;
  }

  try {
    const result = await proctoringService.recordIncident({
      sessionId,
      eventType,
      durationMs: typeof durationMs === 'number' ? durationMs : undefined,
      severity,
      clientTimestamp,
      idempotencyKey,
      metadata,
      evidenceSnapshotBase64,
      requestUser: user
        ? { email: user.email, role: user.role, userId: user.userId, organizationId: user.organizationId }
        : undefined,
    });

    sendSuccess(res, result, 201);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to record proctoring incident', 400);
  }
}

/**
 * 2. Get Attempt Incident Timeline
 */
export async function getAttemptTimeline(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;

  if (!attemptId) {
    sendError(res, 'attemptId parameter is required', 422);
    return;
  }

  try {
    const timeline = await proctoringService.getAttemptTimeline(attemptId, {
      role: user.role,
      organizationId: user.organizationId,
      email: user.email,
    });

    sendSuccess(res, timeline, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to fetch proctoring timeline', 400);
  }
}

/**
 * 3. Get Attempt Proctoring Summary & Trust Score
 */
export async function getAttemptSummary(req: Request, res: Response): Promise<void> {
  const attemptId = req.params.attemptId as string;
  const user = (req as any).user;

  if (!attemptId) {
    sendError(res, 'attemptId parameter is required', 422);
    return;
  }

  try {
    const summary = await proctoringService.getAttemptSummary(attemptId, {
      role: user.role,
      organizationId: user.organizationId,
      email: user.email,
    });

    sendSuccess(res, summary, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to fetch proctoring summary', 400);
  }
}

/**
 * 4. Recruiter Review & Acknowledge Incident
 */
export async function reviewIncident(req: Request, res: Response): Promise<void> {
  const incidentId = req.params.incidentId as string;
  const user = (req as any).user;
  const { reviewed = true, reviewNotes } = req.body;

  if (!incidentId) {
    sendError(res, 'incidentId parameter is required', 422);
    return;
  }

  try {
    const updated = await proctoringService.reviewIncident(incidentId, {
      reviewed: Boolean(reviewed),
      reviewNotes,
      recruiterUserId: user.userId,
      organizationId: user.organizationId,
    });

    sendSuccess(res, updated, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to update incident review', 400);
  }
}

/**
 * 5. Secure Evidence Frame Retrieval (Protected against path traversal & tenant leaks)
 */
export async function getEvidenceFrame(req: Request, res: Response): Promise<void> {
  const incidentId = req.params.incidentId as string;
  const user = (req as any).user;

  if (!incidentId) {
    sendError(res, 'incidentId parameter is required', 422);
    return;
  }

  try {
    const safePath = await proctoringService.getEvidenceSnapshotPath(incidentId, {
      role: user.role,
      organizationId: user.organizationId,
      email: user.email,
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(safePath);
  } catch (err: any) {
    let status = 404;
    if (err?.message?.includes('Access denied')) {
      status = 403;
    } else if (err?.message?.includes('Evidence expired')) {
      status = 410;
    }
    sendError(res, err?.message || 'Failed to retrieve evidence frame', status);
  }
}
