import { prisma } from '../database/prisma';
import { questionIntelligenceService } from './questionIntelligence.service';
import { roundOrchestrationService } from './roundOrchestration.service';
import { consentService, CURRENT_CONSENT_POLICY_VERSION, DEFAULT_MONITORING_CATEGORIES } from './consent.service';
import {
  AttemptStatus,
  SessionStatus,
  MessageRole,
  AnswerMode,
  RoundState,
  ConsentStatus,
} from '@talento/shared';

export interface StartInterviewOptions {
  invitationId?: string;
  inviteToken?: string;
  accessCode?: string;
  candidateEmail?: string;
  consentGiven?: boolean;
  consentPolicyVersion?: string;
  consentCategories?: string[];
  ipAddress?: string;
  userAgent?: string;
}

export interface AutosaveAnswerPayload {
  textAnswer?: string | null;
  codeAnswer?: string | null;
  selectedLanguage?: string | null;
  voiceAudioUrl?: string | null;
  voiceTranscript?: string | null;
  drawingDataJson?: any;
  drawingImageUrl?: string | null;
  selectedOptions?: any;
  numericalAnswer?: number | null;
  hrDetails?: any;
}

export class InterviewSessionService {
  /**
   * Start or Resume an Interview Session for a Candidate
   */
  async startOrResumeSession(options: StartInterviewOptions) {
    const { invitationId, inviteToken, accessCode } = options;

    // 1. Locate and validate Assessment Invitation
    let invitation = null;
    if (invitationId) {
      invitation = await prisma.assessmentInvitation.findUnique({
        where: { id: invitationId },
        include: {
          assessment: {
            include: {
              rounds: { orderBy: { roundOrder: 'asc' } },
            },
          },
          candidate: true,
        },
      });
    } else if (inviteToken) {
      invitation = await prisma.assessmentInvitation.findUnique({
        where: { inviteToken },
        include: {
          assessment: {
            include: {
              rounds: { orderBy: { roundOrder: 'asc' } },
            },
          },
          candidate: true,
        },
      });
    } else if (accessCode) {
      invitation = await prisma.assessmentInvitation.findUnique({
        where: { accessCode },
        include: {
          assessment: {
            include: {
              rounds: { orderBy: { roundOrder: 'asc' } },
            },
          },
          candidate: true,
        },
      });
    }

    if (!invitation) {
      throw new Error('Invalid assessment invitation. Invitation not found.');
    }

    if (new Date() > invitation.expiresAt) {
      throw new Error('This invitation has expired. Contact your recruiter for a new link.');
    }

    if (invitation.status === AttemptStatus.REVOKED) {
      throw new Error('This invitation has been revoked by the administrator.');
    }

    if (invitation.attemptsUsed >= invitation.maxAttempts && invitation.status === AttemptStatus.COMPLETED) {
      throw new Error(`Maximum attempts reached (${invitation.maxAttempts}). Retakes are not permitted.`);
    }

    const { assessment, candidate } = invitation;
    const rounds = assessment.rounds;
    if (rounds.length === 0) {
      throw new Error('Assessment has no configured rounds.');
    }

    // Ensure persistent consent is recorded in PostgreSQL
    const existingConsent = await consentService.hasValidConsent(candidate.id, invitation.id);
    if (!existingConsent) {
      if (options.consentGiven === false) {
        throw new Error('Consent required: Candidate monitoring consent was not granted');
      }
      await consentService.recordConsent({
        candidateId: candidate.id,
        invitationId: invitation.id,
        policyVersion: options.consentPolicyVersion || CURRENT_CONSENT_POLICY_VERSION,
        categoriesDisclosed: options.consentCategories || DEFAULT_MONITORING_CATEGORIES,
        status: ConsentStatus.GRANTED,
        ipAddress: options.ipAddress,
        userAgent: options.userAgent,
      });
    }

    return await prisma.$transaction(async (tx) => {
      // 2. Check for existing active attempt or create a new attempt
      let attempt = await tx.candidateAttempt.findFirst({
        where: {
          invitationId: invitation.id,
          candidateId: candidate.id,
          assessmentId: assessment.id,
          status: AttemptStatus.IN_PROGRESS,
        },
        include: {
          sessions: {
            where: { status: SessionStatus.ACTIVE },
            include: { round: true },
          },
        },
      });

      if (!attempt) {
        const attemptNumber = invitation.attemptsUsed + 1;

        attempt = await tx.candidateAttempt.create({
          data: {
            invitationId: invitation.id,
            candidateId: candidate.id,
            assessmentId: assessment.id,
            attemptNumber,
            status: AttemptStatus.IN_PROGRESS,
            currentRoundOrder: 1,
            startedAt: new Date(),
          },
          include: {
            sessions: {
              where: { status: SessionStatus.ACTIVE },
              include: { round: true },
            },
          },
        });

        // Increment attemptsUsed on invitation
        await tx.assessmentInvitation.update({
          where: { id: invitation.id },
          data: {
            attemptsUsed: { increment: 1 },
            status: AttemptStatus.IN_PROGRESS,
          },
        });

        // Initialize Candidate Round Statuses and snapshot version
        await roundOrchestrationService.initializeAttemptRounds(attempt.id, assessment.id, tx);
      }

      // 3. Find current round
      const currentRound = rounds.find((r) => r.roundOrder === attempt!.currentRoundOrder) || rounds[0];

      // 3.1 Verify State Machine: Ensure round is not LOCKED
      const roundStatus = await tx.candidateRoundStatus.findUnique({
        where: {
          attemptId_roundId: {
            attemptId: attempt.id,
            roundId: currentRound.id,
          },
        },
      });

      if (roundStatus) {
        if (roundStatus.status === RoundState.LOCKED) {
          throw new Error(
            `Cannot start round ${currentRound.roundOrder} (${currentRound.title}). This round is LOCKED because previous mandatory rounds must be completed and passed first.`
          );
        }
        if (roundStatus.status === RoundState.FAILED) {
          throw new Error(
            `Cannot start round ${currentRound.roundOrder} (${currentRound.title}). This round has already FAILED.`
          );
        }
        if (roundStatus.status === RoundState.AVAILABLE) {
          await tx.candidateRoundStatus.update({
            where: { id: roundStatus.id },
            data: {
              status: RoundState.IN_PROGRESS,
              startedAt: new Date(),
            },
          });
        }
      }

      // 4. Check for existing active session for this round
      let activeSession = attempt.sessions.find((s) => s.roundId === currentRound.id);

      if (!activeSession) {
        // Calculate Server-Authoritative Hard Deadline
        const timerMinutes = currentRound.timerMinutes || 20;
        const now = new Date();
        const expiresAt = new Date(now.getTime() + timerMinutes * 60 * 1000);

        activeSession = await tx.interviewSession.create({
          data: {
            attemptId: attempt.id,
            roundId: currentRound.id,
            currentQuestionIndex: 0,
            startedAt: now,
            expiresAt,
            status: SessionStatus.ACTIVE,
          },
          include: { round: true },
        });

        // Reserve questions for this candidate & round using Phase 3 Anti-Repetition Engine
        const assessmentSettings = (assessment.settings as any) || {};
        await questionIntelligenceService.reserveQuestionsForAttempt({
          candidateId: candidate.id,
          assessmentId: assessment.id,
          roundId: currentRound.id,
          count: currentRound.questionCount || 3,
          attemptNumber: attempt.attemptNumber,
          reusePolicy: assessmentSettings.questionReusePolicy,
          reuseAfterDays: assessmentSettings.reuseAfterDays,
        });

        // Seed initial welcoming message from AI Interviewer
        await tx.interviewMessage.create({
          data: {
            sessionId: activeSession.id,
            role: MessageRole.AI,
            content: `Hello ${candidate.firstName}, welcome to ${currentRound.title}. I am your AI interviewer for this assessment. I will present questions one at a time and evaluate your architectural thinking and problem-solving approach. When you are ready, review the question and provide your response using any of the permitted answer modes.`,
          },
        });
      }

      return {
        sessionId: activeSession.id,
        attemptId: attempt.id,
        assessmentTitle: assessment.title,
        roundOrder: currentRound.roundOrder,
        totalRounds: rounds.length,
        roundTitle: currentRound.title,
        expiresAt: activeSession.expiresAt,
      };
    });
  }

  /**
   * Get Live Session State (Questions, Answers, Remaining Server Time, AI Messages)
   */
  async getSessionState(sessionId: string) {
    const session = await prisma.interviewSession.findUnique({
      where: { id: sessionId },
      include: {
        round: {
          include: {
            assessment: {
              select: { id: true, title: true, role: true, topic: true, totalRounds: true },
            },
          },
        },
        attempt: {
          include: {
            candidate: {
              select: { id: true, firstName: true, lastName: true, email: true },
            },
          },
        },
        messages: {
          orderBy: { timestamp: 'asc' },
        },
        answers: {
          include: {
            drawings: true,
          },
        },
      },
    });

    if (!session) {
      throw new Error(`Interview session ${sessionId} not found`);
    }

    // Retrieve questions reserved for this candidate in this round
    const history = await prisma.questionHistory.findMany({
      where: {
        candidateId: session.attempt.candidate.id,
        roundId: session.roundId,
        attemptNumber: session.attempt.attemptNumber,
      },
      include: {
        question: true,
      },
      orderBy: { askedAt: 'asc' },
    });

    const questions = history.map((h, index) => {
      const q = h.question!;
      return {
        id: q.id,
        questionIndex: index,
        questionText: q.questionText,
        topic: q.topic,
        skill: q.skill,
        subtopic: q.subtopic,
        difficulty: q.difficulty,
        questionType: q.questionType,
        allowedModes: (q.allowedModes as AnswerMode[]) || [AnswerMode.TEXT, AnswerMode.VOICE],
        timeLimitSeconds: q.timeLimitSeconds || 300,
        expectedConcepts: (q.expectedConcepts as string[]) || [],
        options: (q.options as string[]) || null,
        category: q.category || null,
        negativeMarking: q.negativeMarking || 0.0,
      };
    });

    // Compute server-authoritative remaining time
    const now = Date.now();
    const expiryTime = session.expiresAt.getTime();
    const remainingSeconds = Math.max(0, Math.floor((expiryTime - now) / 1000));
    const isExpired = remainingSeconds <= 0;

    return {
      session: {
        id: session.id,
        status: session.status,
        startedAt: session.startedAt,
        expiresAt: session.expiresAt,
        remainingSeconds,
        isExpired,
        currentQuestionIndex: session.currentQuestionIndex,
      },
      assessment: session.round.assessment,
      round: {
        id: session.round.id,
        title: session.round.title,
        description: session.round.description,
        roundOrder: session.round.roundOrder,
        roundType: session.round.roundType,
        timerMinutes: session.round.timerMinutes,
        allowedAnswerModes: session.round.allowedAnswerModes,
      },
      candidate: session.attempt.candidate,
      questions,
      answers: session.answers,
      messages: session.messages,
    };
  }

  /**
   * Server-Authoritative Autosave Answer
   */
  async autosaveAnswer(sessionId: string, questionId: string, payload: AutosaveAnswerPayload) {
    const session = await prisma.interviewSession.findUnique({
      where: { id: sessionId },
      include: {
        round: true,
      },
    });

    if (!session) {
      throw new Error('Interview session not found');
    }

    // Server-authoritative deadline check (with 15s network latency grace period)
    const now = Date.now();
    const graceMs = 15000;
    if (now > session.expiresAt.getTime() + graceMs) {
      throw new Error('Interview round timer has expired. Answer cannot be autosaved.');
    }

    const question = await prisma.assessmentQuestion.findUnique({
      where: { id: questionId },
    });

    if (!question) {
      throw new Error('Question not found');
    }

    // Check allowed modes
    const allowedModes = (question.allowedModes as AnswerMode[]) || [AnswerMode.TEXT];
    if (payload.codeAnswer && !allowedModes.includes(AnswerMode.CODE)) {
      throw new Error(`Code mode is not permitted for question ${questionId}`);
    }
    if (payload.drawingDataJson && !allowedModes.includes(AnswerMode.DRAWING)) {
      throw new Error(`Drawing whiteboard mode is not permitted for question ${questionId}`);
    }

    // For objective questions (e.g. Round 2): compute isCorrect and scoreAchieved if question has correctAnswers
    let isCorrect: boolean | null = null;
    let scoreAchieved: number | null = null;

    if (question.correctAnswers && Array.isArray(question.correctAnswers) && question.correctAnswers.length > 0) {
      if (payload.selectedOptions) {
        const candidateOpts = Array.isArray(payload.selectedOptions) ? payload.selectedOptions : [payload.selectedOptions];
        const correctSet = new Set(question.correctAnswers.map((a: any) => String(a).trim().toLowerCase()));
        const isMatch =
          candidateOpts.length === question.correctAnswers.length &&
          candidateOpts.every((opt: any) => correctSet.has(String(opt).trim().toLowerCase()));
        isCorrect = isMatch;
        scoreAchieved = isMatch ? 100 : (question.negativeMarking ? -(question.negativeMarking * 100) : 0);
      } else if (payload.numericalAnswer !== undefined && payload.numericalAnswer !== null) {
        const expectedNum = parseFloat(String((question.correctAnswers as any[])[0]));
        const isMatch = Math.abs(payload.numericalAnswer - expectedNum) < 0.001;
        isCorrect = isMatch;
        scoreAchieved = isMatch ? 100 : (question.negativeMarking ? -(question.negativeMarking * 100) : 0);
      }
    }

    return await prisma.$transaction(async (tx) => {
      // If HR details provided in Round 6, persist on Attempt
      if (payload.hrDetails && session.attemptId) {
        await tx.candidateAttempt.update({
          where: { id: session.attemptId },
          data: { hrDetails: payload.hrDetails },
        });
      }

      const answer = await tx.candidateAnswer.upsert({
        where: {
          sessionId_questionId: {
            sessionId,
            questionId,
          },
        },
        create: {
          sessionId,
          questionId,
          textAnswer: payload.textAnswer || null,
          codeAnswer: payload.codeAnswer || null,
          voiceAudioUrl: payload.voiceAudioUrl || null,
          voiceTranscript: payload.voiceTranscript || null,
          selectedOptions: payload.selectedOptions !== undefined ? payload.selectedOptions : undefined,
          numericalAnswer: payload.numericalAnswer !== undefined ? payload.numericalAnswer : undefined,
          isCorrect: isCorrect !== null ? isCorrect : undefined,
          scoreAchieved: scoreAchieved !== null ? scoreAchieved : undefined,
          autoSavedAt: new Date(),
        },
        update: {
          textAnswer: payload.textAnswer !== undefined ? payload.textAnswer : undefined,
          codeAnswer: payload.codeAnswer !== undefined ? payload.codeAnswer : undefined,
          voiceAudioUrl: payload.voiceAudioUrl !== undefined ? payload.voiceAudioUrl : undefined,
          voiceTranscript: payload.voiceTranscript !== undefined ? payload.voiceTranscript : undefined,
          selectedOptions: payload.selectedOptions !== undefined ? payload.selectedOptions : undefined,
          numericalAnswer: payload.numericalAnswer !== undefined ? payload.numericalAnswer : undefined,
          isCorrect: isCorrect !== null ? isCorrect : undefined,
          scoreAchieved: scoreAchieved !== null ? scoreAchieved : undefined,
          autoSavedAt: new Date(),
        },
      });

      // If drawing canvas is provided, upsert CandidateDrawing
      if (payload.drawingDataJson) {
        const existingDrawing = await tx.candidateDrawing.findFirst({
          where: { sessionId, questionId },
        });

        if (existingDrawing) {
          await tx.candidateDrawing.update({
            where: { id: existingDrawing.id },
            data: {
              drawingDataJson: payload.drawingDataJson,
              imageUrl: payload.drawingImageUrl || existingDrawing.imageUrl,
              answerId: answer.id,
            },
          });
        } else {
          await tx.candidateDrawing.create({
            data: {
              sessionId,
              questionId,
              answerId: answer.id,
              drawingDataJson: payload.drawingDataJson,
              imageUrl: payload.drawingImageUrl || '/uploads/drawings/default.png',
            },
          });
        }
      }

      return answer;
    });
  }

  /**
   * Final Submission of Answer & Advance Question/Round
   */
  async submitAnswer(sessionId: string, questionId: string, payload: AutosaveAnswerPayload) {
    const savedAnswer = await this.autosaveAnswer(sessionId, questionId, payload);

    return await prisma.$transaction(async (tx) => {
      // Mark answer submitted
      const submitted = await tx.candidateAnswer.update({
        where: { id: savedAnswer.id },
        data: {
          submittedAt: new Date(),
        },
      });

      // Update question history wasAnswered
      await tx.questionHistory.updateMany({
        where: {
          questionId,
          round: { sessions: { some: { id: sessionId } } },
        },
        data: { wasAnswered: true },
      });

      // Record candidate answer message in interview context
      const answerSummary = payload.voiceTranscript || payload.textAnswer || (payload.codeAnswer ? 'Code solution provided' : 'Answer submitted');
      await tx.interviewMessage.create({
        data: {
          sessionId,
          role: MessageRole.CANDIDATE,
          content: answerSummary.slice(0, 500),
        },
      });

      // Advance question index
      const session = await tx.interviewSession.update({
        where: { id: sessionId },
        data: {
          currentQuestionIndex: { increment: 1 },
        },
      });

      // Post AI response acknowledging submission
      await tx.interviewMessage.create({
        data: {
          sessionId,
          role: MessageRole.AI,
          content: 'Thank you for your response. Your answer has been saved and timestamped.',
        },
      });

      return {
        answer: submitted,
        currentQuestionIndex: session.currentQuestionIndex,
      };
    });
  }

  /**
   * Complete Active Round or Complete Full Assessment
   */
  async completeRound(sessionId: string, forceScore?: number) {
    return await roundOrchestrationService.evaluateAndCompleteRound({
      sessionId,
      forceScore,
    });
  }
}

export const interviewSessionService = new InterviewSessionService();
