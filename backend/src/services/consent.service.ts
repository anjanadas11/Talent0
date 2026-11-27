import { prisma } from '../database/prisma';
import { ConsentStatus } from '@talento/shared';

export interface RecordConsentInput {
  candidateId: string;
  invitationId: string;
  attemptId?: string;
  policyVersion?: string;
  categoriesDisclosed?: string[];
  status?: ConsentStatus;
  accommodationNotes?: string;
  ipAddress?: string;
  userAgent?: string;
}

export const CURRENT_CONSENT_POLICY_VERSION = '2026.1';
export const DEFAULT_MONITORING_CATEGORIES = [
  'CAMERA_PRESENCE',
  'AUDIO_RECORDING',
  'FULLSCREEN_LOCK',
  'FOCUS_LOSS',
  'WINDOW_BLUR',
];

export class ConsentService {
  /**
   * Record candidate consent in PostgreSQL with authoritative server timestamp
   */
  async recordConsent(input: RecordConsentInput) {
    const {
      candidateId,
      invitationId,
      attemptId,
      policyVersion = CURRENT_CONSENT_POLICY_VERSION,
      categoriesDisclosed = DEFAULT_MONITORING_CATEGORIES,
      status = ConsentStatus.GRANTED,
      accommodationNotes,
      ipAddress,
      userAgent,
    } = input;

    // Verify invitation belongs to candidate
    const invitation = await prisma.assessmentInvitation.findUnique({
      where: { id: invitationId },
      include: { candidate: true },
    });

    if (!invitation) {
      throw new Error('Invitation not found');
    }

    if (invitation.candidateId !== candidateId) {
      throw new Error('Access denied: Candidate ID does not match invitation owner');
    }

    // Check for existing consent record (prevent silent overwrites & preserve audit history)
    const existing = await prisma.candidateConsent.findFirst({
      where: {
        candidateId,
        invitationId,
        policyVersion,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      // If candidate already granted consent under this policy version, do not overwrite silently
      if (existing.status === ConsentStatus.GRANTED && status === ConsentStatus.GRANTED) {
        return existing;
      }

      // If status changed (e.g. accommodation requested or revoked), create a versioned audit record
      return await prisma.candidateConsent.create({
        data: {
          candidateId,
          invitationId,
          attemptId: attemptId || existing.attemptId,
          policyVersion,
          categoriesDisclosed,
          status,
          serverTimestamp: new Date(),
          ipAddress,
          userAgent,
          accommodationNotes: accommodationNotes || existing.accommodationNotes,
        },
      });
    }

    // Create new persistent consent record
    return await prisma.candidateConsent.create({
      data: {
        candidateId,
        invitationId,
        attemptId,
        policyVersion,
        categoriesDisclosed,
        status,
        serverTimestamp: new Date(),
        ipAddress,
        userAgent,
        accommodationNotes,
      },
    });
  }

  /**
   * Verify whether active GRANTED consent exists for this candidate & invitation
   */
  async hasValidConsent(candidateId: string, invitationId: string, policyVersion: string = CURRENT_CONSENT_POLICY_VERSION): Promise<boolean> {
    const consent = await prisma.candidateConsent.findFirst({
      where: {
        candidateId,
        invitationId,
        policyVersion,
        status: ConsentStatus.GRANTED,
        revokedAt: null,
      },
    });

    return Boolean(consent);
  }

  /**
   * Request accessibility accommodation
   */
  async requestAccommodation(candidateId: string, invitationId: string, notes: string) {
    return this.recordConsent({
      candidateId,
      invitationId,
      status: ConsentStatus.ACCOMMODATION_REQUESTED,
      accommodationNotes: notes,
    });
  }

  /**
   * Withdraw consent
   */
  async withdrawConsent(candidateId: string, invitationId: string) {
    const consent = await prisma.candidateConsent.findFirst({
      where: {
        candidateId,
        invitationId,
        status: ConsentStatus.GRANTED,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!consent) {
      throw new Error('No active granted consent found to withdraw');
    }

    return await prisma.candidateConsent.update({
      where: { id: consent.id },
      data: {
        status: ConsentStatus.REVOKED,
        revokedAt: new Date(),
      },
    });
  }

  /**
   * Retrieve active consent record
   */
  async getConsent(invitationId: string, candidateId?: string) {
    const where: any = { invitationId };
    if (candidateId) {
      where.candidateId = candidateId;
    }

    return await prisma.candidateConsent.findFirst({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const consentService = new ConsentService();
