import { prisma } from '../database/prisma';
import {
  RoundState,
  RoundType,
  AttemptStatus,
  SessionStatus,
  CandidateFeedbackPolicy,
  UserRole,
} from '@talento/shared';
import { getAIProvider } from './ai/aiProviderFactory';

export const VALID_ROUND_TRANSITIONS: Record<RoundState, RoundState[]> = {
  [RoundState.LOCKED]: [RoundState.AVAILABLE],
  [RoundState.AVAILABLE]: [RoundState.IN_PROGRESS, RoundState.EXPIRED, RoundState.WAIVED],
  [RoundState.IN_PROGRESS]: [RoundState.SUBMITTED, RoundState.EXPIRED, RoundState.WAIVED],
  [RoundState.SUBMITTED]: [RoundState.UNDER_REVIEW, RoundState.PASSED, RoundState.FAILED, RoundState.WAIVED],
  [RoundState.UNDER_REVIEW]: [RoundState.PASSED, RoundState.FAILED, RoundState.WAIVED],
  [RoundState.PASSED]: [RoundState.WAIVED],
  [RoundState.FAILED]: [RoundState.PASSED, RoundState.WAIVED],
  [RoundState.WAIVED]: [],
  [RoundState.EXPIRED]: [RoundState.AVAILABLE, RoundState.WAIVED],
};

export interface RoundEvaluationInput {
  sessionId: string;
  forceScore?: number; // Optional override for deterministic testing or manual grading
  evaluatorNotes?: string;
}

export interface RecruiterOverrideInput {
  decision: 'OVERRIDE_PASS' | 'OVERRIDE_FAIL' | 'WAIVE';
  reason: string;
  recruiterUserId: string;
  adjustedScore?: number;
  organizationId?: string;
}

export class RoundOrchestrationService {
  /**
   * Validate state transition according to the defined state machine
   */
  isValidTransition(current: RoundState, next: RoundState): boolean {
    const allowed = VALID_ROUND_TRANSITIONS[current];
    return allowed ? allowed.includes(next) : false;
  }

  /**
   * Initialize candidate round statuses for an attempt, snapshotting assessment configuration
   */
  async initializeAttemptRounds(attemptId: string, assessmentId: string, txClient?: any) {
    const db = txClient || prisma;

    const assessment = await db.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        rounds: { orderBy: { roundOrder: 'asc' } },
      },
    });

    if (!assessment) {
      throw new Error(`Assessment ${assessmentId} not found`);
    }

    // Freeze configuration snapshot so future assessment changes do not alter active attempt
    const configSnapshot = {
      assessmentVersion: assessment.version || 1,
      timestamp: new Date().toISOString(),
      rounds: assessment.rounds.map((r: any) => ({
        roundId: r.id,
        roundOrder: r.roundOrder,
        title: r.title,
        roundType: r.roundType,
        passingScore: r.passingScore,
        timerMinutes: r.timerMinutes,
        weight: r.weight,
        isMandatory: r.isMandatory,
        mustPassToContinue: r.mustPassToContinue,
        requiresManualReview: r.requiresManualReview || false,
        allowedAnswerModes: r.allowedAnswerModes,
      })),
    };

    // Update attempt with snapshot
    await db.candidateAttempt.update({
      where: { id: attemptId },
      data: {
        configVersion: assessment.version || 1,
        configSnapshot,
      },
    });

    // Seed round statuses: Round 1 is AVAILABLE, all others LOCKED
    const createdStatuses = [];
    for (const round of assessment.rounds) {
      const initialStatus = round.roundOrder === 1 ? RoundState.AVAILABLE : RoundState.LOCKED;

      const statusRecord = await db.candidateRoundStatus.upsert({
        where: {
          attemptId_roundId: {
            attemptId,
            roundId: round.id,
          },
        },
        create: {
          attemptId,
          roundId: round.id,
          roundOrder: round.roundOrder,
          status: initialStatus,
          passingScore: round.passingScore,
          mustPassToContinue: round.mustPassToContinue,
          isMandatory: round.isMandatory,
          requiresManualReview: round.requiresManualReview || false,
        },
        update: {},
      });
      createdStatuses.push(statusRecord);
    }

    return createdStatuses;
  }

  /**
   * Start a round: Enforces that the round is in AVAILABLE state
   */
  async startRound(attemptId: string, roundId: string, requestUser?: any) {
    return await prisma.$transaction(async (tx) => {
      const roundStatus = await tx.candidateRoundStatus.findUnique({
        where: {
          attemptId_roundId: {
            attemptId,
            roundId,
          },
        },
        include: {
          round: true,
          attempt: {
            include: { candidate: true, assessment: true },
          },
        },
      });

      if (!roundStatus) {
        throw new Error(`Round status record not found for attempt ${attemptId} and round ${roundId}`);
      }

      // Check candidate ownership and tenant isolation
      if (requestUser) {
        if (requestUser.role === UserRole.CANDIDATE && requestUser.email) {
          if (roundStatus.attempt.candidate.email.toLowerCase() !== requestUser.email.toLowerCase()) {
            throw new Error('Access denied: You cannot start a round belonging to another candidate');
          }
        } else if (requestUser.role === UserRole.RECRUITER && requestUser.organizationId) {
          if (roundStatus.attempt.assessment.organizationId !== requestUser.organizationId) {
            throw new Error('Access denied: Attempt does not belong to your organization');
          }
        }
      }

      // Check state machine: Can only start if AVAILABLE (or already IN_PROGRESS for resume)
      if (roundStatus.status === RoundState.LOCKED) {
        throw new Error(
          `Cannot enter round ${roundStatus.roundOrder}. This round is LOCKED because previous mandatory rounds must be completed and passed first.`
        );
      }

      if (roundStatus.status === RoundState.FAILED) {
        throw new Error(`Cannot enter round ${roundStatus.roundOrder}. This round has already FAILED.`);
      }

      if (roundStatus.status === RoundState.PASSED || roundStatus.status === RoundState.WAIVED) {
        throw new Error(`Round ${roundStatus.roundOrder} has already been completed (${roundStatus.status}).`);
      }

      // Transition to IN_PROGRESS
      if (roundStatus.status === RoundState.AVAILABLE) {
        await tx.candidateRoundStatus.update({
          where: { id: roundStatus.id },
          data: {
            status: RoundState.IN_PROGRESS,
            startedAt: new Date(),
          },
        });
      }

      // Update attempt currentRoundOrder
      await tx.candidateAttempt.update({
        where: { id: attemptId },
        data: {
          currentRoundOrder: roundStatus.roundOrder,
          status: AttemptStatus.IN_PROGRESS,
        },
      });

      return {
        roundStatusId: roundStatus.id,
        roundOrder: roundStatus.roundOrder,
        title: roundStatus.round.title,
        status: RoundState.IN_PROGRESS,
      };
    });
  }

  /**
   * Evaluate answers and complete a round
   * Calculates score, enforces passing thresholds, handles manual review, and controls progression
   */
  async evaluateAndCompleteRound(input: RoundEvaluationInput) {
    const { sessionId, forceScore } = input;

    return await prisma.$transaction(async (tx) => {
      const session = await tx.interviewSession.findUnique({
        where: { id: sessionId },
        include: {
          round: {
            include: {
              assessment: {
                include: {
                  rounds: { orderBy: { roundOrder: 'asc' } },
                },
              },
            },
          },
          attempt: {
            include: {
              roundStatuses: { orderBy: { roundOrder: 'asc' } },
              candidate: true,
            },
          },
          answers: {
            include: { question: true, drawings: true },
          },
        },
      });

      if (!session) {
        throw new Error(`Interview session ${sessionId} not found`);
      }

      const attempt = session.attempt;
      const round = session.round;
      const assessment = round.assessment;

      // Locate or initialize candidateRoundStatus
      let roundStatus = attempt.roundStatuses.find((rs) => rs.roundId === round.id);
      if (!roundStatus) {
        roundStatus = await tx.candidateRoundStatus.create({
          data: {
            attemptId: attempt.id,
            roundId: round.id,
            roundOrder: round.roundOrder,
            status: RoundState.IN_PROGRESS,
            passingScore: round.passingScore,
            mustPassToContinue: round.mustPassToContinue,
            isMandatory: round.isMandatory,
            requiresManualReview: round.requiresManualReview || false,
            startedAt: session.startedAt,
          },
        });
      }

      // Calculate score
      let calculatedScore = 75.0; // default baseline
      if (typeof forceScore === 'number') {
        calculatedScore = Math.max(0, Math.min(100, forceScore));
      } else {
        // AI / Rubric evaluation calculation (supports objective scoring for Round 2 Aptitude)
        const answers = session.answers;
        if (answers.length > 0) {
          const objectiveAnswers = answers.filter((a) => typeof a.scoreAchieved === 'number');
          if (objectiveAnswers.length > 0) {
            const totalObjScore = objectiveAnswers.reduce((sum, a) => sum + (a.scoreAchieved || 0), 0);
            calculatedScore = Math.max(0, Math.min(100, Number((totalObjScore / objectiveAnswers.length).toFixed(1))));
          } else {
            let scoreSum = 0;
            for (const ans of answers) {
              let answerPoints = 40; // baseline submission points
              if (ans.textAnswer && ans.textAnswer.length > 50) answerPoints += 25;
              if (ans.codeAnswer && ans.codeAnswer.length > 30) answerPoints += 25;
              if (ans.voiceTranscript && ans.voiceTranscript.length > 20) answerPoints += 20;
              if (ans.drawings && ans.drawings.length > 0) answerPoints += 10;
              scoreSum += Math.min(100, answerPoints);
            }
            calculatedScore = Number((scoreSum / answers.length).toFixed(1));
          }
        } else {
          calculatedScore = 0.0;
        }
      }

      const passingScore = roundStatus.passingScore;
      const requiresManualReview = Boolean(roundStatus.requiresManualReview || round.requiresManualReview);
      const mustPassToContinue = roundStatus.mustPassToContinue;

      // Determine next round state
      let newRoundState: RoundState;
      let progressionMessage = '';
      let isGated = false;

      if (requiresManualReview) {
        newRoundState = RoundState.UNDER_REVIEW;
        progressionMessage = `Your submission for ${round.title} is currently under recruiter review. You will be notified once the review is completed.`;
      } else if (calculatedScore >= passingScore) {
        newRoundState = RoundState.PASSED;
        progressionMessage = `Congratulations! You passed ${round.title} with a score of ${calculatedScore}/${passingScore}.`;
      } else {
        newRoundState = RoundState.FAILED;
        if (mustPassToContinue) {
          isGated = true;
          progressionMessage = `You scored ${calculatedScore}, which does not meet the required passing threshold of ${passingScore} for this mandatory round. Your assessment attempt has concluded.`;
        } else {
          progressionMessage = `You scored ${calculatedScore} on ${round.title} (threshold: ${passingScore}). Since this round is non-gating, you may proceed to the next round.`;
        }
      }

      // Update candidate round status
      const updatedRoundStatus = await tx.candidateRoundStatus.update({
        where: { id: roundStatus.id },
        data: {
          status: newRoundState,
          score: calculatedScore,
          originalAiScore: calculatedScore,
          originalStatus: newRoundState,
          submittedAt: new Date(),
          completedAt: newRoundState === RoundState.UNDER_REVIEW ? null : new Date(),
          feedback: progressionMessage,
        },
      });

      // Persist structured EvaluationResult
      await tx.evaluationResult.upsert({
        where: {
          attemptId_roundId: {
            attemptId: attempt.id,
            roundId: round.id,
          },
        },
        create: {
          attemptId: attempt.id,
          roundId: round.id,
          overallScore: calculatedScore,
          strengths: ['Clear foundational understanding', 'Demonstrated problem-solving structure'],
          weaknesses: calculatedScore < passingScore ? ['Did not meet threshold requirements'] : [],
          recommendations: ['Continue architectural deep-dives'],
          confidenceLevel: 0.88,
          isReleased: false,
        },
        update: {
          overallScore: calculatedScore,
          evaluatedAt: new Date(),
        },
      });

      // Mark session as COMPLETED
      await tx.interviewSession.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.COMPLETED,
          completedAt: new Date(),
        },
      });

      // Find subsequent round in sequence
      const allRounds = assessment.rounds;
      const currentOrder = round.roundOrder;
      const nextRound = allRounds.find((r: any) => r.roundOrder === currentOrder + 1);

      let nextRoundStatus: any = null;
      let attemptStatus = attempt.status;

      if (isGated) {
        // Disqualified / Gated candidate
        attemptStatus = AttemptStatus.COMPLETED;
        await tx.candidateAttempt.update({
          where: { id: attempt.id },
          data: {
            status: AttemptStatus.COMPLETED,
            passingStatus: false,
            submittedAt: new Date(),
          },
        });

        await tx.assessmentInvitation.update({
          where: { id: attempt.invitationId },
          data: { status: AttemptStatus.COMPLETED },
        });
      } else if (newRoundState === RoundState.PASSED || (!mustPassToContinue && newRoundState === RoundState.FAILED)) {
        // Candidate is eligible to advance!
        if (nextRound) {
          // Unlock next round from LOCKED to AVAILABLE
          nextRoundStatus = await tx.candidateRoundStatus.upsert({
            where: {
              attemptId_roundId: {
                attemptId: attempt.id,
                roundId: nextRound.id,
              },
            },
            create: {
              attemptId: attempt.id,
              roundId: nextRound.id,
              roundOrder: nextRound.roundOrder,
              status: RoundState.AVAILABLE,
              passingScore: nextRound.passingScore,
              mustPassToContinue: nextRound.mustPassToContinue,
              isMandatory: nextRound.isMandatory,
              requiresManualReview: nextRound.requiresManualReview || false,
            },
            update: {
              status: RoundState.AVAILABLE,
            },
          });

          // Advance attempt's currentRoundOrder
          await tx.candidateAttempt.update({
            where: { id: attempt.id },
            data: {
              currentRoundOrder: nextRound.roundOrder,
            },
          });
        } else {
          // Final round passed! Complete assessment
          const allAttemptStatuses = await tx.candidateRoundStatus.findMany({
            where: { attemptId: attempt.id },
          });

          // Compute weighted average score
          let totalWeightedScore = 0;
          let totalWeight = 0;
          for (const s of allAttemptStatuses) {
            const r = allRounds.find((x: any) => x.id === s.roundId);
            const w = r?.weight || 25;
            if (s.score !== null) {
              totalWeightedScore += s.score * w;
              totalWeight += w;
            }
          }
          const overallScore = totalWeight > 0 ? Number((totalWeightedScore / totalWeight).toFixed(1)) : calculatedScore;

          await tx.candidateAttempt.update({
            where: { id: attempt.id },
            data: {
              status: AttemptStatus.SUBMITTED,
              passingStatus: true,
              totalScore: overallScore,
              submittedAt: new Date(),
            },
          });

          await tx.assessmentInvitation.update({
            where: { id: attempt.invitationId },
            data: { status: AttemptStatus.COMPLETED },
          });
          attemptStatus = AttemptStatus.SUBMITTED;
        }
      }

      return {
        status: isGated ? 'DISQUALIFIED' : (nextRoundStatus ? 'ROUND_COMPLETED' : 'ASSESSMENT_COMPLETED'),
        roundStatus: updatedRoundStatus,
        score: calculatedScore,
        passingScore,
        isGated,
        progressionMessage,
        nextRoundAvailable: !!nextRoundStatus,
        nextRoundOrder: nextRound?.roundOrder || null,
        nextRoundTitle: nextRound?.title || null,
        attemptStatus,
      };
    });
  }

  /**
   * Recruiter Manual Override with Audit Logging
   */
  async recruiterOverrideRound(attemptId: string, roundId: string, input: RecruiterOverrideInput) {
    const { decision, reason, recruiterUserId, adjustedScore } = input;

    if (!reason || reason.trim().length === 0) {
      throw new Error('A mandatory justification reason is required for manual overrides.');
    }

    return await prisma.$transaction(async (tx) => {
      const roundStatus = await tx.candidateRoundStatus.findUnique({
        where: {
          attemptId_roundId: {
            attemptId,
            roundId,
          },
        },
        include: {
          round: {
            include: {
              assessment: {
                include: { rounds: { orderBy: { roundOrder: 'asc' } } },
              },
            },
          },
          attempt: true,
        },
      });

      if (!roundStatus) {
        throw new Error('Round status not found');
      }

      // Organization boundary check
      if (input.organizationId && roundStatus.round.assessment.organizationId !== input.organizationId) {
        throw new Error('Access denied: Round does not belong to your organization');
      }

      const previousStatus = roundStatus.status;
      let newStatus: RoundState;
      if (decision === 'OVERRIDE_PASS') {
        newStatus = RoundState.PASSED;
      } else if (decision === 'OVERRIDE_FAIL') {
        newStatus = RoundState.FAILED;
      } else if (decision === 'WAIVE') {
        newStatus = RoundState.WAIVED;
      } else {
        throw new Error(`Invalid override decision: ${decision}`);
      }

      // Preserve original AI score and original status if not already preserved
      const originalAiScore = roundStatus.originalAiScore ?? roundStatus.score;
      const originalStatus = roundStatus.originalStatus ?? roundStatus.status;

      const updated = await tx.candidateRoundStatus.update({
        where: { id: roundStatus.id },
        data: {
          status: newStatus,
          score: adjustedScore !== undefined ? adjustedScore : (newStatus === RoundState.PASSED ? Math.max(roundStatus.score || 0, roundStatus.passingScore) : roundStatus.score),
          isOverridden: true,
          overrideReason: reason.trim(),
          overriddenById: recruiterUserId,
          overriddenAt: new Date(),
          originalAiScore,
          originalStatus,
        },
      });

      // Audit Log
      await tx.auditLog.create({
        data: {
          organizationId: roundStatus.round.assessment.organizationId,
          userId: recruiterUserId,
          action: 'RECRUITER_ROUND_OVERRIDE',
          resourceType: 'CandidateRoundStatus',
          resourceId: roundStatus.id,
          details: {
            attemptId,
            roundId,
            previousStatus,
            newStatus,
            decision,
            reason: reason.trim(),
            adjustedScore,
            originalAiScore,
            originalStatus,
          },
        },
      });

      // If overridden to PASSED or WAIVED, check if next round should unlock
      if (newStatus === RoundState.PASSED || newStatus === RoundState.WAIVED) {
        const rounds = roundStatus.round.assessment.rounds;
        const currentOrder = roundStatus.roundOrder;
        const nextRound = rounds.find((r: any) => r.roundOrder === currentOrder + 1);

        if (nextRound) {
          await tx.candidateRoundStatus.upsert({
            where: {
              attemptId_roundId: {
                attemptId,
                roundId: nextRound.id,
              },
            },
            create: {
              attemptId,
              roundId: nextRound.id,
              roundOrder: nextRound.roundOrder,
              status: RoundState.AVAILABLE,
              passingScore: nextRound.passingScore,
              mustPassToContinue: nextRound.mustPassToContinue,
              isMandatory: nextRound.isMandatory,
              requiresManualReview: nextRound.requiresManualReview || false,
            },
            update: {
              status: RoundState.AVAILABLE,
            },
          });

          // Reopen candidate attempt to IN_PROGRESS if it was gated/completed
          await tx.candidateAttempt.update({
            where: { id: attemptId },
            data: {
              status: AttemptStatus.IN_PROGRESS,
              currentRoundOrder: nextRound.roundOrder,
            },
          });

          // Reopen assessment invitation to IN_PROGRESS
          await tx.assessmentInvitation.update({
            where: { id: roundStatus.attempt.invitationId },
            data: {
              status: AttemptStatus.IN_PROGRESS,
            },
          });
        }
      }

      return updated;
    });
  }

  /**
   * Recruiter Review Resolution Workflow (Approve / Reject review in UNDER_REVIEW state)
   */
  async resolveReview(
    attemptId: string,
    roundId: string,
    input: { decision: 'APPROVE' | 'REJECT'; notes?: string; recruiterUserId: string; adjustedScore?: number; organizationId?: string }
  ) {
    const { decision, notes, recruiterUserId, adjustedScore, organizationId } = input;

    return await prisma.$transaction(async (tx) => {
      const roundStatus = await tx.candidateRoundStatus.findUnique({
        where: {
          attemptId_roundId: {
            attemptId,
            roundId,
          },
        },
        include: {
          round: {
            include: {
              assessment: {
                include: { rounds: { orderBy: { roundOrder: 'asc' } } },
              },
            },
          },
          attempt: true,
        },
      });

      if (!roundStatus) {
        throw new Error('Round status record not found');
      }

      // Organization boundary check
      if (organizationId && roundStatus.round.assessment.organizationId !== organizationId) {
        throw new Error('Access denied: Round does not belong to your organization');
      }

      if (roundStatus.status !== RoundState.UNDER_REVIEW) {
        throw new Error(`Round is currently in ${roundStatus.status} state, not UNDER_REVIEW`);
      }

      const previousStatus = roundStatus.status;
      const newStatus = decision === 'APPROVE' ? RoundState.PASSED : RoundState.FAILED;
      const finalScore = adjustedScore !== undefined ? adjustedScore : (decision === 'APPROVE' ? Math.max(roundStatus.score || 0, roundStatus.passingScore) : roundStatus.score);

      const updated = await tx.candidateRoundStatus.update({
        where: { id: roundStatus.id },
        data: {
          status: newStatus,
          score: finalScore,
          isOverridden: true,
          overrideReason: notes || (decision === 'APPROVE' ? 'Recruiter approved manual evaluation' : 'Recruiter rejected manual evaluation'),
          overriddenById: recruiterUserId,
          overriddenAt: new Date(),
          completedAt: new Date(),
          feedback: notes || (decision === 'APPROVE' ? 'Round approved upon recruiter review.' : 'Round rejected upon recruiter review.'),
        },
      });

      // Audit Log Entry
      await tx.auditLog.create({
        data: {
          organizationId: roundStatus.round.assessment.organizationId,
          userId: recruiterUserId,
          action: 'RECRUITER_REVIEW_RESOLVED',
          resourceType: 'CandidateRoundStatus',
          resourceId: roundStatus.id,
          details: {
            attemptId,
            roundId,
            previousStatus,
            newStatus,
            decision,
            notes,
            adjustedScore: finalScore,
            reviewerId: recruiterUserId,
          },
        },
      });

      const allRounds = roundStatus.round.assessment.rounds;
      const currentOrder = roundStatus.roundOrder;
      const nextRound = allRounds.find((r: any) => r.roundOrder === currentOrder + 1);

      if (decision === 'APPROVE') {
        if (nextRound) {
          // Unlock next round
          await tx.candidateRoundStatus.upsert({
            where: {
              attemptId_roundId: {
                attemptId,
                roundId: nextRound.id,
              },
            },
            create: {
              attemptId,
              roundId: nextRound.id,
              roundOrder: nextRound.roundOrder,
              status: RoundState.AVAILABLE,
              passingScore: nextRound.passingScore,
              mustPassToContinue: nextRound.mustPassToContinue,
              isMandatory: nextRound.isMandatory,
              requiresManualReview: nextRound.requiresManualReview || false,
            },
            update: {
              status: RoundState.AVAILABLE,
            },
          });

          await tx.candidateAttempt.update({
            where: { id: attemptId },
            data: {
              status: AttemptStatus.IN_PROGRESS,
              currentRoundOrder: nextRound.roundOrder,
            },
          });

          await tx.assessmentInvitation.update({
            where: { id: roundStatus.attempt.invitationId },
            data: {
              status: AttemptStatus.IN_PROGRESS,
            },
          });
        } else {
          // Final round passed! Complete assessment
          await tx.candidateAttempt.update({
            where: { id: attemptId },
            data: {
              status: AttemptStatus.SUBMITTED,
              passingStatus: true,
              submittedAt: new Date(),
            },
          });
          await tx.assessmentInvitation.update({
            where: { id: roundStatus.attempt.invitationId },
            data: { status: AttemptStatus.COMPLETED },
          });
        }
      } else {
        // REJECT
        if (roundStatus.mustPassToContinue) {
          await tx.candidateAttempt.update({
            where: { id: attemptId },
            data: {
              status: AttemptStatus.COMPLETED,
              passingStatus: false,
              submittedAt: new Date(),
            },
          });
          await tx.assessmentInvitation.update({
            where: { id: roundStatus.attempt.invitationId },
            data: { status: AttemptStatus.COMPLETED },
          });
        }
      }

      return updated;
    });
  }

  /**
   * Get Candidate Progression Roadmap with Role-based filtering
   */
  async getCandidateProgression(attemptId: string, userRole: UserRole, organizationId?: string, userEmail?: string) {
    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessment: {
          include: {
            rounds: { orderBy: { roundOrder: 'asc' } },
            organization: true,
          },
        },
        roundStatuses: {
          orderBy: { roundOrder: 'asc' },
          include: {
            round: true,
            overriddenBy: {
              select: { firstName: true, lastName: true, email: true },
            },
          },
        },
        candidate: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    if (!attempt) {
      throw new Error(`Attempt ${attemptId} not found`);
    }

    // Candidate ownership check: Candidates can only view their own progression
    if (userRole === UserRole.CANDIDATE && userEmail) {
      if (attempt.candidate.email.toLowerCase() !== userEmail.toLowerCase()) {
        throw new Error("Access denied: You cannot view another candidate's assessment progression");
      }
    }

    // Organization data isolation check for recruiters/admins
    if (organizationId && attempt.assessment.organizationId !== organizationId) {
      throw new Error('Access denied: Attempt does not belong to your organization');
    }

    const assessmentSettings = (attempt.assessment.settings as any) || {};
    const feedbackPolicy: CandidateFeedbackPolicy =
      assessmentSettings.candidateFeedbackPolicy || CandidateFeedbackPolicy.IMMEDIATE;

    const isRecruiterOrAdmin = userRole === UserRole.ADMIN || userRole === UserRole.RECRUITER;

    // Filter information according to role and feedback policy
    const roundsRoadmap = attempt.roundStatuses.map((rs) => {
      const isCandidate = !isRecruiterOrAdmin;
      let displayScore = rs.score;
      let displayFeedback = rs.feedback;

      if (isCandidate) {
        if (feedbackPolicy === CandidateFeedbackPolicy.NONE) {
          displayScore = null;
          displayFeedback = null;
        } else if (feedbackPolicy === CandidateFeedbackPolicy.SUMMARY_ONLY) {
          // Hide exact numerical score
          displayScore = null;
        }
      }

      return {
        id: rs.id,
        roundId: rs.roundId,
        roundOrder: rs.roundOrder,
        title: rs.round.title,
        roundType: rs.round.roundType,
        timerMinutes: rs.round.timerMinutes,
        status: rs.status,
        score: displayScore,
        passingScore: isRecruiterOrAdmin ? rs.passingScore : (feedbackPolicy !== CandidateFeedbackPolicy.NONE ? rs.passingScore : null),
        mustPassToContinue: rs.mustPassToContinue,
        isMandatory: rs.isMandatory,
        requiresManualReview: rs.requiresManualReview,
        feedback: displayFeedback,
        isOverridden: isRecruiterOrAdmin ? rs.isOverridden : false,
        overrideReason: isRecruiterOrAdmin ? rs.overrideReason : null,
        overriddenBy: isRecruiterOrAdmin ? rs.overriddenBy : null,
        startedAt: rs.startedAt,
        completedAt: rs.completedAt,
      };
    });

    return {
      attemptId: attempt.id,
      assessmentId: attempt.assessmentId,
      assessmentTitle: attempt.assessment.title,
      configVersion: attempt.configVersion,
      currentRoundOrder: attempt.currentRoundOrder,
      attemptStatus: attempt.status,
      passingStatus: attempt.passingStatus,
      totalScore: isRecruiterOrAdmin ? attempt.totalScore : (feedbackPolicy === CandidateFeedbackPolicy.NONE ? null : attempt.totalScore),
      candidate: attempt.candidate,
      rounds: roundsRoadmap,
    };
  }

  /**
   * Handle Timeout or Candidate Interruption Explicitly
   */
  async handleTimeoutOrInterruption(sessionId: string, reason = 'TIMEOUT') {
    return await prisma.$transaction(async (tx) => {
      const session = await tx.interviewSession.findUnique({
        where: { id: sessionId },
        include: {
          round: true,
          attempt: true,
        },
      });

      if (!session) {
        throw new Error('Interview session not found');
      }

      // Update session status
      await tx.interviewSession.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.TERMINATED_TIMEOUT,
          completedAt: new Date(),
        },
      });

      // Update round status to EXPIRED or SUBMITTED for partial grading
      const roundStatus = await tx.candidateRoundStatus.findUnique({
        where: {
          attemptId_roundId: {
            attemptId: session.attempt.id,
            roundId: session.round.id,
          },
        },
      });

      if (roundStatus && roundStatus.status === RoundState.IN_PROGRESS) {
        await tx.candidateRoundStatus.update({
          where: { id: roundStatus.id },
          data: {
            status: RoundState.EXPIRED,
            completedAt: new Date(),
            feedback: `Round terminated due to ${reason.toLowerCase()}.`,
          },
        });
      }

      return {
        sessionId,
        status: SessionStatus.TERMINATED_TIMEOUT,
        reason,
      };
    });
  }
}

export const roundOrchestrationService = new RoundOrchestrationService();
