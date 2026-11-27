import fs from 'fs';
import path from 'path';
import { prisma } from '../database/prisma';
import { consentService } from './consent.service';
import { proctoringRetentionService } from './proctoringRetention.service';
import {
  IncidentType,
  IncidentSeverity,
  UserRole,
  ProctoringSummaryDto,
} from '@talento/shared';
import { io } from '../index';

export interface RecordIncidentInput {
  sessionId: string;
  eventType: IncidentType;
  durationMs?: number;
  severity?: IncidentSeverity;
  clientTimestamp?: number | string | Date;
  idempotencyKey?: string;
  metadata?: Record<string, any>;
  evidenceSnapshotBase64?: string;
  requestUser?: {
    email?: string;
    role?: UserRole;
    userId?: string;
    organizationId?: string;
  };
}

export interface ReviewIncidentInput {
  reviewed: boolean;
  reviewNotes?: string;
  recruiterUserId: string;
  organizationId: string;
}

export class ProctoringService {
  /**
   * Determine incident severity based on event type, duration, and context
   */
  classifySeverity(eventType: IncidentType, durationMs: number = 0, explicitSeverity?: IncidentSeverity): IncidentSeverity {
    if (explicitSeverity) {
      return explicitSeverity;
    }

    switch (eventType) {
      case IncidentType.MULTIPLE_FACES:
      case IncidentType.DEVICE_UNAVAILABLE:
      case IncidentType.WEBCAM_DISCONNECTED:
        return IncidentSeverity.HIGH;

      case IncidentType.FACE_NOT_DETECTED:
        return durationMs >= 8000 ? IncidentSeverity.HIGH : IncidentSeverity.MEDIUM;

      case IncidentType.LOOKING_AWAY:
        if (durationMs >= 10000) return IncidentSeverity.HIGH;
        if (durationMs >= 4000) return IncidentSeverity.MEDIUM;
        return IncidentSeverity.LOW;

      case IncidentType.TAB_SWITCH:
        if (durationMs >= 10000) return IncidentSeverity.HIGH;
        if (durationMs >= 3000) return IncidentSeverity.MEDIUM;
        return IncidentSeverity.LOW;

      case IncidentType.FULLSCREEN_EXIT:
        return IncidentSeverity.MEDIUM;

      case IncidentType.WINDOW_BLUR:
        return durationMs >= 5000 ? IncidentSeverity.MEDIUM : IncidentSeverity.LOW;

      case IncidentType.MIC_DISCONNECTED:
        return durationMs >= 10000 ? IncidentSeverity.MEDIUM : IncidentSeverity.LOW;

      default:
        return IncidentSeverity.LOW;
    }
  }

  /**
   * Non-punitive candidate warning message
   */
  getWarningMessage(eventType: IncidentType): string {
    switch (eventType) {
      case IncidentType.TAB_SWITCH:
      case IncidentType.WINDOW_BLUR:
        return 'Please maintain your active focus on the assessment workspace.';
      case IncidentType.FULLSCREEN_EXIT:
        return 'Assessment must be completed in fullscreen. Please return to fullscreen.';
      case IncidentType.FACE_NOT_DETECTED:
        return 'Face not detected. Please remain clearly visible in your webcam frame.';
      case IncidentType.MULTIPLE_FACES:
        return 'Notice: Multiple individuals detected in webcam frame. Please ensure you are alone.';
      case IncidentType.LOOKING_AWAY:
        return 'Notice: Sustained gaze deviation detected. Please focus on your screen.';
      case IncidentType.WEBCAM_DISCONNECTED:
        return 'Webcam video stream was disconnected. Please check your camera connection.';
      case IncidentType.MIC_DISCONNECTED:
        return 'Microphone audio stream is muted or unavailable.';
      default:
        return 'Proctoring monitoring notification.';
    }
  }

  /**
   * Save visual review snapshot from Base64
   */
  private saveSnapshot(attemptId: string, base64Data: string): string | null {
    try {
      const uploadDir = path.resolve(process.cwd(), 'uploads', 'proctoring');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      // Strip potential header like "data:image/png;base64,"
      const cleaned = base64Data.replace(/^data:image\/\w+;base64,/, '');
      const buffer = Buffer.from(cleaned, 'base64');
      const filename = `snap-${attemptId}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}.png`;
      const filePath = path.join(uploadDir, filename);

      fs.writeFileSync(filePath, buffer);
      return `/uploads/proctoring/${filename}`;
    } catch (err) {
      console.error('[ProctoringService] Failed to save snapshot:', err);
      return null;
    }
  }

  /**
   * Record a proctoring incident event
   */
  async recordIncident(input: RecordIncidentInput) {
    const { sessionId, eventType, durationMs = 0, clientTimestamp, idempotencyKey, metadata, evidenceSnapshotBase64, requestUser } = input;

    // Validate duration bounds (reject negative or non-finite values)
    if (typeof durationMs !== 'number' || durationMs < 0 || !Number.isFinite(durationMs)) {
      throw new Error('Invalid durationMs: Duration must be a non-negative finite number');
    }
    if (durationMs > 14400000) {
      throw new Error('Invalid durationMs: Duration exceeds maximum allowable threshold (4 hours)');
    }

    // Validate client timestamp if provided
    if (clientTimestamp) {
      const parsedClientTime = new Date(clientTimestamp).getTime();
      if (Number.isNaN(parsedClientTime)) {
        throw new Error('Invalid clientTimestamp: Must be a valid date or millisecond timestamp');
      }
      if (parsedClientTime > Date.now() + 10000) {
        throw new Error('Invalid clientTimestamp: Event timestamp cannot be in the future');
      }
    }

    // Verify session
    const session = await prisma.interviewSession.findUnique({
      where: { id: sessionId },
      include: {
        attempt: {
          include: { candidate: true, assessment: true },
        },
      },
    });

    if (!session) {
      throw new Error(`Interview session ${sessionId} not found`);
    }

    // Authentication and ownership verification
    if (!requestUser) {
      throw new Error('Authentication required: A valid authenticated session is required to record proctoring events');
    }

    if (requestUser.role === UserRole.CANDIDATE && requestUser.email) {
      if (session.attempt.candidate.email.toLowerCase() !== requestUser.email.toLowerCase()) {
        throw new Error('Access denied: You cannot record proctoring events for another candidate');
      }
    } else if (
      (requestUser.role === UserRole.RECRUITER || requestUser.role === UserRole.ADMIN) &&
      requestUser.organizationId
    ) {
      if (session.attempt.assessment.organizationId !== requestUser.organizationId) {
        throw new Error('Access denied: Session does not belong to your organization');
      }
    }

    // Verify candidate consent is active in PostgreSQL
    const hasConsent = await consentService.hasValidConsent(
      session.attempt.candidate.id,
      session.attempt.invitationId
    );
    if (!hasConsent) {
      throw new Error('Consent required: Candidate monitoring consent must be granted before recording proctoring events');
    }

    // Idempotency check: Replay protection via idempotencyKey
    if (idempotencyKey) {
      const existingKey = await prisma.proctoringEvent.findFirst({
        where: {
          attemptId: session.attempt.id,
          idempotencyKey,
        },
      });
      if (existingKey) {
        return {
          event: existingKey,
          integrityScore: session.attempt.integrityScore ?? 100,
          totalFlags: session.attempt.proctoringFlagsCount,
          warningMessage: this.getWarningMessage(eventType),
          idempotent: true,
        };
      }
    }

    // Prevent duplicate incident flooding / uncontrolled deductions
    // Matches rapid identical pings (same event type and duration within 2000ms)
    const recentDuplicate = await prisma.proctoringEvent.findFirst({
      where: {
        attemptId: session.attempt.id,
        eventType,
        timestamp: {
          gte: new Date(Date.now() - 2000),
        },
      },
      orderBy: { timestamp: 'desc' },
    });

    const isDuplicatePing =
      recentDuplicate &&
      !evidenceSnapshotBase64 &&
      recentDuplicate.durationMs === durationMs;

    if (isDuplicatePing && recentDuplicate) {
      const totalDuration = (recentDuplicate.durationMs || 0) + (durationMs || 0);
      const newSeverity = this.classifySeverity(eventType, totalDuration, input.severity);

      const updated = await prisma.proctoringEvent.update({
        where: { id: recentDuplicate.id },
        data: {
          durationMs: totalDuration,
          severity: newSeverity,
          metadata: { ...((recentDuplicate.metadata as any) || {}), ...(metadata || {}) },
        },
      });

      return {
        event: updated,
        integrityScore: session.attempt.integrityScore ?? 100,
        totalFlags: session.attempt.proctoringFlagsCount,
        warningMessage: this.getWarningMessage(eventType),
      };
    }

    // Candidates cannot arbitrarily supply explicit severity override; server classification enforced
    let effectiveExplicitSeverity = input.severity;
    if (requestUser.role === UserRole.CANDIDATE) {
      effectiveExplicitSeverity = undefined;
    }

    const severity = this.classifySeverity(eventType, durationMs, effectiveExplicitSeverity);
    let evidenceSnapshotUrl: string | null = null;

    if (evidenceSnapshotBase64 && evidenceSnapshotBase64.trim().length > 0) {
      evidenceSnapshotUrl = this.saveSnapshot(session.attempt.id, evidenceSnapshotBase64);
    }

    // Persist proctoring event and atomically increment attempt flags
    const result = await prisma.$transaction(async (tx) => {
      const event = await tx.proctoringEvent.create({
        data: {
          attemptId: session.attempt.id,
          candidateId: session.attempt.candidate.id,
          eventType,
          durationMs,
          severity,
          clientTimestamp: clientTimestamp ? new Date(clientTimestamp) : null,
          idempotencyKey: idempotencyKey || null,
          metadata: metadata || {},
          evidenceSnapshotUrl,
        },
      });

      // Update attempt flags count and compute running integrity score
      const allEvents = await tx.proctoringEvent.findMany({
        where: { attemptId: session.attempt.id },
        select: { severity: true },
      });

      let high = 0;
      let medium = 0;
      let low = 0;
      for (const ev of allEvents) {
        if (ev.severity === IncidentSeverity.HIGH) high++;
        else if (ev.severity === IncidentSeverity.MEDIUM) medium++;
        else low++;
      }

      // Deductions: HIGH = 20, MEDIUM = 5, LOW = 1
      let calculatedIntegrity = Math.max(0, Math.min(100, 100 - (high * 20 + medium * 5 + low * 1)));

      // Precedence consistency guarantee:
      // If ANY high-severity incident is present, score can NEVER remain above 80 (strictly < 85)
      if (high > 0) {
        calculatedIntegrity = Math.min(calculatedIntegrity, 80);
      }

      await tx.candidateAttempt.update({
        where: { id: session.attempt.id },
        data: {
          proctoringFlagsCount: allEvents.length,
          integrityScore: calculatedIntegrity,
        },
      });

      return { event, calculatedIntegrity, totalFlags: allEvents.length };
    });

    const warningMessage = this.getWarningMessage(eventType);

    // Broadcast real-time Socket.IO notification if io is active
    try {
      io.to(`session:${sessionId}`).emit('proctoring_incident_logged', {
        id: result.event.id,
        eventType,
        severity,
        warningMessage,
        integrityScore: result.calculatedIntegrity,
        timestamp: result.event.timestamp,
      });
    } catch (err) {
      // Non-critical socket notification error
    }

    return {
      event: result.event,
      integrityScore: result.calculatedIntegrity,
      totalFlags: result.totalFlags,
      warningMessage,
    };
  }

  /**
   * Get Chronological Incident Timeline for an Attempt
   */
  async getAttemptTimeline(
    attemptId: string,
    requestUser: { role: UserRole; organizationId?: string; email?: string }
  ) {
    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: {
        candidate: true,
        assessment: true,
      },
    });

    if (!attempt) {
      throw new Error(`Candidate attempt ${attemptId} not found`);
    }

    // Role-based authorization
    if (requestUser.role === UserRole.CANDIDATE && requestUser.email) {
      if (attempt.candidate.email.toLowerCase() !== requestUser.email.toLowerCase()) {
        throw new Error("Access denied: You cannot view another candidate's proctoring timeline");
      }
    } else if (
      (requestUser.role === UserRole.RECRUITER || requestUser.role === UserRole.ADMIN) &&
      requestUser.organizationId
    ) {
      if (attempt.assessment.organizationId !== requestUser.organizationId) {
        throw new Error('Access denied: Attempt does not belong to your organization');
      }
    }

    const events = await prisma.proctoringEvent.findMany({
      where: { attemptId },
      orderBy: { timestamp: 'asc' },
      include: {
        reviewedBy: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    return events;
  }

  /**
   * Get Comprehensive Proctoring Summary & Trust Score Breakdown
   */
  async getAttemptSummary(
    attemptId: string,
    requestUser: { role: UserRole; organizationId?: string; email?: string }
  ): Promise<ProctoringSummaryDto> {
    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: {
        candidate: true,
        assessment: true,
      },
    });

    if (!attempt) {
      throw new Error(`Candidate attempt ${attemptId} not found`);
    }

    if (requestUser.role === UserRole.CANDIDATE && requestUser.email) {
      if (attempt.candidate.email.toLowerCase() !== requestUser.email.toLowerCase()) {
        throw new Error("Access denied: You cannot view another candidate's proctoring summary");
      }
    } else if (
      (requestUser.role === UserRole.RECRUITER || requestUser.role === UserRole.ADMIN) &&
      requestUser.organizationId
    ) {
      if (attempt.assessment.organizationId !== requestUser.organizationId) {
        throw new Error('Access denied: Attempt does not belong to your organization');
      }
    }

    const events = await prisma.proctoringEvent.findMany({
      where: { attemptId },
      orderBy: { timestamp: 'asc' },
    });

    const severityCounts = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
    };

    const eventTypeCounts: Record<IncidentType, number> = {
      [IncidentType.TAB_SWITCH]: 0,
      [IncidentType.WINDOW_BLUR]: 0,
      [IncidentType.FULLSCREEN_EXIT]: 0,
      [IncidentType.FACE_NOT_DETECTED]: 0,
      [IncidentType.MULTIPLE_FACES]: 0,
      [IncidentType.LOOKING_AWAY]: 0,
      [IncidentType.WEBCAM_DISCONNECTED]: 0,
      [IncidentType.MIC_DISCONNECTED]: 0,
      [IncidentType.DEVICE_UNAVAILABLE]: 0,
    };

    for (const ev of events) {
      severityCounts[ev.severity]++;
      eventTypeCounts[ev.eventType] = (eventTypeCounts[ev.eventType] || 0) + 1;
    }

    // Deductions: HIGH = 20, MEDIUM = 5, LOW = 1
    let integrityScore = Math.max(
      0,
      Math.min(100, 100 - (severityCounts.HIGH * 20 + severityCounts.MEDIUM * 5 + severityCounts.LOW * 1))
    );

    // Precedence consistency guarantee:
    // If ANY high-severity incident is present, score can NEVER remain above 80 (strictly < 85)
    if (severityCounts.HIGH > 0) {
      integrityScore = Math.min(integrityScore, 80);
    }

    let trustStatus: 'VERIFIED' | 'SUSPICIOUS' | 'FLAGGED_FOR_REVIEW' = 'VERIFIED';
    if (severityCounts.HIGH >= 2 || integrityScore < 60) {
      trustStatus = 'FLAGGED_FOR_REVIEW';
    } else if (severityCounts.HIGH === 1 || severityCounts.MEDIUM >= 3 || integrityScore < 85) {
      trustStatus = 'SUSPICIOUS';
    }

    const needsReview = trustStatus !== 'VERIFIED';

    return {
      attemptId,
      totalIncidents: events.length,
      severityCounts,
      eventTypeCounts,
      integrityScore,
      trustStatus,
      needsReview,
      firstIncidentAt: events.length > 0 ? events[0].timestamp.toISOString() : null,
      lastIncidentAt: events.length > 0 ? events[events.length - 1].timestamp.toISOString() : null,
    };
  }

  /**
   * Recruiter Incident Review with Audit Logging
   */
  async reviewIncident(incidentId: string, input: ReviewIncidentInput) {
    const { reviewed, reviewNotes, recruiterUserId, organizationId } = input;

    return await prisma.$transaction(async (tx) => {
      const incident = await tx.proctoringEvent.findUnique({
        where: { id: incidentId },
        include: {
          attempt: {
            include: { assessment: true },
          },
        },
      });

      if (!incident) {
        throw new Error(`Proctoring incident ${incidentId} not found`);
      }

      // Organization boundary check
      if (incident.attempt.assessment.organizationId !== organizationId) {
        throw new Error('Access denied: Incident does not belong to your organization');
      }

      const updated = await tx.proctoringEvent.update({
        where: { id: incidentId },
        data: {
          reviewed,
          reviewNotes: reviewNotes || null,
          reviewedById: recruiterUserId,
          reviewedAt: new Date(),
        },
        include: {
          reviewedBy: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      });

      // Audit Log
      await tx.auditLog.create({
        data: {
          organizationId,
          userId: recruiterUserId,
          action: 'PROCTORING_INCIDENT_REVIEWED',
          resourceType: 'ProctoringEvent',
          resourceId: incidentId,
          details: {
            attemptId: incident.attemptId,
            eventType: incident.eventType,
            reviewed,
            reviewNotes,
          },
        },
      });

      return updated;
    });
  }

  /**
   * Securely retrieve physical evidence snapshot path after strict authorization & traversal checks
   */
  async getEvidenceSnapshotPath(
    incidentId: string,
    requestUser: { role: UserRole; organizationId?: string; email?: string }
  ): Promise<string> {
    const incident = await prisma.proctoringEvent.findUnique({
      where: { id: incidentId },
      include: {
        attempt: {
          include: { candidate: true, assessment: true },
        },
      },
    });

    if (!incident) {
      throw new Error(`Incident ${incidentId} not found`);
    }

    // Role-based authorization
    if (requestUser.role === UserRole.CANDIDATE && requestUser.email) {
      if (incident.attempt.candidate.email.toLowerCase() !== requestUser.email.toLowerCase()) {
        throw new Error("Access denied: You cannot view another candidate's evidence frame");
      }
    } else if (
      (requestUser.role === UserRole.RECRUITER || requestUser.role === UserRole.ADMIN) &&
      requestUser.organizationId
    ) {
      if (incident.attempt.assessment.organizationId !== requestUser.organizationId) {
        throw new Error('Access denied: Incident does not belong to your organization');
      }
    }

    if (!incident.evidenceSnapshotUrl) {
      throw new Error('No visual evidence snapshot associated with this incident');
    }

    // Check retention policy & expiration
    if (
      incident.evidenceSnapshotUrl === '[PURGED_RETENTION_POLICY]' ||
      incident.purgedAt ||
      proctoringRetentionService.isEvidenceExpired(incident.timestamp)
    ) {
      throw new Error('Evidence expired: Visual snapshot was purged in accordance with the 30-day retention policy');
    }

    // Strict path traversal defense: Extract only the filename
    const filename = path.basename(incident.evidenceSnapshotUrl);
    const expectedDir = path.resolve(process.cwd(), 'uploads', 'proctoring');
    const safePath = path.resolve(expectedDir, filename);

    if (!safePath.startsWith(expectedDir)) {
      throw new Error('Access denied: Path traversal detected');
    }

    if (!fs.existsSync(safePath)) {
      throw new Error('Evidence snapshot file not found on storage');
    }

    return safePath;
  }
}

export const proctoringService = new ProctoringService();
