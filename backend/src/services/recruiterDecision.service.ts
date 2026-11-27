import { prisma } from '../database/prisma';
import { evaluationEngineService } from './evaluationEngine.service';
import { RecruiterDecision, RecruiterHiringDecisionDto } from '@talento/shared';

export interface RecordDecisionInput {
  attemptId: string;
  recruiterUserId: string;
  organizationId: string;
  decision: RecruiterDecision;
  justification: string;
}

export interface OverrideScoreInput {
  attemptId: string;
  competencyScoreId: string;
  newScore: number;
  justification: string;
  recruiterUserId: string;
  organizationId: string;
}

export class RecruiterDecisionService {
  /**
   * 1. Record human-controlled recruiter hiring decision
   */
  async recordDecision(input: RecordDecisionInput): Promise<RecruiterHiringDecisionDto> {
    const { attemptId, recruiterUserId, organizationId, decision, justification } = input;

    if (!justification || justification.trim().length < 10) {
      throw new Error('Mandatory justification required: Please provide substantive reasoning for this decision (min 10 characters)');
    }

    if (!Object.values(RecruiterDecision).includes(decision)) {
      throw new Error(`Invalid decision. Must be one of: ${Object.values(RecruiterDecision).join(', ')}`);
    }

    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessment: true,
        candidate: true,
        intelligenceProfile: true,
      },
    });

    if (!attempt) {
      throw new Error(`CandidateAttempt ${attemptId} not found`);
    }

    // Enforce organization tenant isolation
    if (attempt.assessment.organizationId !== organizationId) {
      throw new Error('Access denied: Candidate attempt belongs to another organization');
    }

    // Ensure candidate intelligence profile exists
    let profile = attempt.intelligenceProfile;
    if (!profile) {
      const created = await evaluationEngineService.aggregateIntelligenceProfile(attemptId);
      profile = await prisma.candidateIntelligenceProfile.findUnique({ where: { id: created.id } });
    }

    if (!profile) {
      throw new Error('Failed to resolve candidate intelligence profile');
    }

    // Determine AI recommendation recommendation baseline based on overallScore
    let aiRecommendation = 'HOLD';
    if (profile.overallScore >= 80) aiRecommendation = 'HIRE';
    else if (profile.overallScore >= 65) aiRecommendation = 'ADVANCE';
    else aiRecommendation = 'HOLD';

    return await prisma.$transaction(async (tx) => {
      // Find previous latest decision
      const previous = await tx.recruiterHiringDecision.findFirst({
        where: { profileId: profile.id, isLatest: true },
      });

      // Atomically mark any existing latest decision as not latest (race condition safe)
      await tx.recruiterHiringDecision.updateMany({
        where: { profileId: profile.id, isLatest: true },
        data: { isLatest: false },
      });

      const version = previous ? previous.version + 1 : 1;

      // Create new decision record
      const hiringDecision = await tx.recruiterHiringDecision.create({
        data: {
          profileId: profile.id,
          attemptId,
          recruiterId: recruiterUserId,
          decision,
          justification: justification.trim(),
          aiRecommendation,
          previousDecision: previous ? previous.decision : null,
          version,
          isLatest: true,
        },
        include: {
          recruiter: true,
        },
      });

      // Update intelligence profile status
      await tx.candidateIntelligenceProfile.update({
        where: { id: profile.id },
        data: {
          evaluationStatus: 'HUMAN_REVIEWED',
          reviewedById: recruiterUserId,
          reviewedAt: new Date(),
        },
      });

      // Create immutable AuditLog entry in PostgreSQL
      await tx.auditLog.create({
        data: {
          organizationId,
          userId: recruiterUserId,
          action: 'RECRUITER_HIRING_DECISION_RECORDED',
          resourceType: 'CandidateAttempt',
          resourceId: attemptId,
          details: {
            decision,
            justification,
            aiRecommendation,
            version,
            candidateEmail: attempt.candidate.email,
          },
        },
      });

      return {
        id: hiringDecision.id,
        profileId: hiringDecision.profileId,
        attemptId: hiringDecision.attemptId,
        recruiterId: hiringDecision.recruiterId,
        decision: hiringDecision.decision as unknown as RecruiterDecision,
        justification: hiringDecision.justification,
        aiRecommendation: hiringDecision.aiRecommendation,
        previousDecision: (hiringDecision.previousDecision ? hiringDecision.previousDecision : null) as unknown as RecruiterDecision | null,
        version: hiringDecision.version,
        decidedAt: hiringDecision.decidedAt.toISOString(),
        recruiterName: `${hiringDecision.recruiter.firstName} ${hiringDecision.recruiter.lastName}`,
        isLatest: hiringDecision.isLatest,
      };
    });
  }

  /**
   * 2. Recruiter Competency Score Correction & Override
   */
  async overrideCompetencyScore(input: OverrideScoreInput) {
    const { attemptId, competencyScoreId, newScore, justification, recruiterUserId, organizationId } = input;

    if (typeof newScore !== 'number' || newScore < 0 || newScore > 100) {
      throw new Error('Invalid score: Must be a number between 0 and 100');
    }

    if (!justification || justification.trim().length < 10) {
      throw new Error('Mandatory justification required for score adjustment (min 10 characters)');
    }

    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: { assessment: true },
    });

    if (!attempt || attempt.assessment.organizationId !== organizationId) {
      throw new Error('Access denied or attempt not found');
    }

    const scoreRecord = await prisma.competencyScore.findUnique({
      where: { id: competencyScoreId },
      include: { evaluationResult: true },
    });

    if (!scoreRecord || scoreRecord.evaluationResult.attemptId !== attemptId) {
      throw new Error('Competency score record not found in this candidate attempt');
    }

    let performanceLevel = 'DEVELOPING';
    if (newScore >= 85) performanceLevel = 'EXEMPLARY';
    else if (newScore >= 70) performanceLevel = 'PROFICIENT';

    await prisma.$transaction(async (tx) => {
      // Update competency score
      await tx.competencyScore.update({
        where: { id: competencyScoreId },
        data: {
          score: newScore,
          performanceLevel,
          rationale: `${scoreRecord.rationale} [Recruiter Adjusted: ${justification}]`,
          isSufficientEvidence: true,
        },
      });

      // Recalculate evaluation result overall score for this round
      const allScores = await tx.competencyScore.findMany({
        where: { evaluationResultId: scoreRecord.evaluationResultId },
      });
      const validScores = allScores.filter((s) => s.isSufficientEvidence);
      const newRoundScore =
        validScores.length > 0
          ? Math.round(validScores.reduce((acc, s) => acc + s.score, 0) / validScores.length)
          : 0;

      await tx.evaluationResult.update({
        where: { id: scoreRecord.evaluationResultId },
        data: {
          overallScore: newRoundScore,
          isOverridden: true,
          overriddenById: recruiterUserId,
          overriddenAt: new Date(),
          overrideReason: justification,
          status: 'HUMAN_REVIEWED',
        },
      });

      // Create AuditLog entry
      await tx.auditLog.create({
        data: {
          organizationId,
          userId: recruiterUserId,
          action: 'RECRUITER_COMPETENCY_SCORE_OVERRIDDEN',
          resourceType: 'CompetencyScore',
          resourceId: competencyScoreId,
          details: {
            competencyName: scoreRecord.competencyName,
            oldScore: scoreRecord.score,
            newScore,
            justification,
          },
        },
      });
    });

    // Recalculate intelligence profile snapshot
    const updatedProfile = await evaluationEngineService.aggregateIntelligenceProfile(attemptId, {
      reason: `RECRUITER_SCORE_ADJUSTMENT: ${scoreRecord.competencyName} changed to ${newScore}`,
      triggeredById: recruiterUserId,
    });

    return {
      id: competencyScoreId,
      competencyName: scoreRecord.competencyName,
      score: newScore,
      maxScore: scoreRecord.maxScore,
      performanceLevel,
      isOverridden: true,
      justification,
      profile: updatedProfile,
    };
  }

  /**
   * 3. Get Decision History for a Candidate Attempt
   */
  async getDecisionHistory(attemptId: string, organizationId: string): Promise<RecruiterHiringDecisionDto[]> {
    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: { assessment: true },
    });

    if (!attempt || attempt.assessment.organizationId !== organizationId) {
      throw new Error('Access denied or candidate attempt not found');
    }

    const decisions = await prisma.recruiterHiringDecision.findMany({
      where: { attemptId },
      include: { recruiter: true },
      orderBy: { decidedAt: 'desc' },
    });

    return decisions.map((d) => ({
      id: d.id,
      profileId: d.profileId,
      attemptId: d.attemptId,
      recruiterId: d.recruiterId,
      decision: d.decision as unknown as RecruiterDecision,
      justification: d.justification,
      aiRecommendation: d.aiRecommendation,
      previousDecision: (d.previousDecision ? d.previousDecision : null) as unknown as RecruiterDecision | null,
      version: d.version,
      decidedAt: d.decidedAt.toISOString(),
      recruiterName: `${d.recruiter.firstName} ${d.recruiter.lastName}`,
      isLatest: d.isLatest,
    }));
  }
}

export const recruiterDecisionService = new RecruiterDecisionService();
