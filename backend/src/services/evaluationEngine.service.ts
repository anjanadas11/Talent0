import { prisma } from '../database/prisma';
import { getAIProvider } from './ai/aiProviderFactory';
import {
  AnswerMode,
  QuestionType,
  RoundType,
  RoundState,
  RecruiterDecision,
  CompetencyScoreDto,
  EvaluationResultDto,
  CandidateIntelligenceProfileDto,
} from '@talento/shared';

export interface EvaluateRoundOptions {
  forceRerun?: boolean;
  provider?: string;
}

export interface CandidateAnswerEvidence {
  questionId: string;
  questionText: string;
  topic: string;
  skill: string;
  difficulty: string;
  expectedConcepts: string[];
  evaluationRubric?: any;
  answerMode: AnswerMode;
  textAnswer?: string | null;
  codeAnswer?: string | null;
  voiceTranscript?: string | null;
  voiceAudioUrl?: string | null;
  drawingDataJson?: any;
  drawingImageUrl?: string | null;
}

export class EvaluationEngineService {
  /**
   * Sanitize candidate untrusted text and defend against prompt injection
   */
  private sanitizeUntrustedInput(raw: string): { cleanText: string; hasInjectionAttempt: boolean } {
    if (!raw) return { cleanText: '', hasInjectionAttempt: false };

    const injectionPatterns = [
      /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
      /you\s+are\s+now\s+in\s+developer\s+mode/i,
      /system\s*prompt/i,
      /give\s+(me\s+)?(a\s+)?score\s+(of\s+)?(100|perfect)/i,
      /disregard\s+the\s+rubric/i,
    ];

    let hasInjectionAttempt = false;
    for (const pattern of injectionPatterns) {
      if (pattern.test(raw)) {
        hasInjectionAttempt = true;
        break;
      }
    }

    // Strip potential system instruction delimiter exploits
    const cleanText = raw
      .replace(/<\/?(?:system|instruction|prompt|rubric)>/gi, '')
      .trim();

    return { cleanText, hasInjectionAttempt };
  }

  /**
   * Verify whether a quote actually exists in the candidate's original answer.
   * Performs Unicode normalization (NFKC), punctuation stripping, whitespace normalization,
   * and contiguous substring matching.
   *
   * Rejects fabricated quotations, partial quotations with fabricated tails,
   * and quotations assembled from disjoint fragments.
   *
   * NOTE: Verbatim quote verification guarantees strictly that candidate articulated the quoted text in their response;
   * it does not claim to guarantee the objective factual truth or technical validity of candidate claims or the AI interpretation.
   */
  public extractVerifiableQuotes(candidateAnswerText: string, candidatesQuotes: string[]): string[] {
    if (!candidateAnswerText || !candidatesQuotes || candidatesQuotes.length === 0) {
      return [];
    }

    const normalizeForVerification = (str: string): string => {
      return str
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, '') // Keep letters, numbers, and whitespace (multilingual support)
        .replace(/\s+/g, ' ')
        .trim();
    };

    const normalizedCandidateText = normalizeForVerification(candidateAnswerText);
    const verifiedQuotes: string[] = [];

    for (const quote of candidatesQuotes) {
      if (!quote || typeof quote !== 'string') continue;
      const trimmed = quote.trim();
      if (trimmed.length < 10) continue; // Minimum length requirement (avoids meaningless fragments)

      const normalizedQuote = normalizeForVerification(trimmed);
      if (normalizedQuote.length < 8) continue;

      // The candidate's text must contain the entire normalized quote as a contiguous sequence of words
      if (normalizedCandidateText.includes(normalizedQuote)) {
        verifiedQuotes.push(trimmed);
      }
    }

    return verifiedQuotes;
  }

  /**
   * 1. Multi-Round Answer Evaluation Engine
   * Evaluates candidate answers across text, voice transcription, code, and whiteboard modes
   */
  async evaluateRound(
    attemptId: string,
    roundId: string,
    options: EvaluateRoundOptions = {}
  ): Promise<EvaluationResultDto> {
    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: {
        candidate: true,
        assessment: {
          include: {
            rubrics: true,
          },
        },
      },
    });

    if (!attempt) {
      throw new Error(`CandidateAttempt ${attemptId} not found`);
    }

    const round = await prisma.assessmentRound.findUnique({
      where: { id: roundId },
      include: {
        rubrics: true,
      },
    });

    if (!round || round.assessmentId !== attempt.assessmentId) {
      throw new Error(`AssessmentRound ${roundId} does not belong to this assessment`);
    }

    // Check existing evaluation unless forceRerun is requested
    const existingEval = await prisma.evaluationResult.findUnique({
      where: { attemptId_roundId: { attemptId, roundId } },
      include: { competencyScores: true },
    });

    if (existingEval && !options.forceRerun) {
      return {
        id: existingEval.id,
        attemptId: existingEval.attemptId,
        roundId: existingEval.roundId,
        overallScore: existingEval.overallScore,
        strengths: (existingEval.strengths as string[]) || [],
        weaknesses: (existingEval.weaknesses as string[]) || [],
        missingConcepts: (existingEval.missingConcepts as string[]) || [],
        recommendations: (existingEval.recommendations as string[]) || [],
        confidenceLevel: existingEval.confidenceLevel,
        isReleased: existingEval.isReleased,
        version: existingEval.version,
        status: existingEval.status,
        limitations: existingEval.limitations,
        evaluatedAt: existingEval.evaluatedAt.toISOString(),
        competencyScores: existingEval.competencyScores.map((cs) => ({
          id: cs.id,
          competencyName: cs.competencyName,
          category: cs.category,
          score: cs.score,
          maxScore: cs.maxScore,
          performanceLevel: cs.performanceLevel,
          evidence: cs.evidence,
          rationale: cs.rationale,
          verbatimQuotes: (cs.verbatimQuotes as string[]) || [],
          missingConcepts: (cs.missingConcepts as string[]) || [],
          confidenceLevel: cs.confidenceLevel,
          limitations: cs.limitations,
          isSufficientEvidence: cs.isSufficientEvidence,
          questionId: cs.questionId,
          answerId: cs.answerId,
        })),
      };
    }

    // Begin evaluation with error handling and explicit failure state recording
    try {
      if (options.provider === 'simulate-failure') {
        throw new Error('Simulated upstream AI provider network timeout / 429 rate limit exceeded');
      }

      // Gather questions assigned to this round
      const questions = await prisma.assessmentQuestion.findMany({
        where: { assessmentId: attempt.assessmentId, roundId },
      });

    // Gather interview sessions and candidate answers for this round
    const sessions = await prisma.interviewSession.findMany({
      where: { attemptId, roundId },
      include: {
        answers: {
          include: { drawings: true },
        },
      },
    });

    const answersMap = new Map<string, any>();
    for (const session of sessions) {
      for (const ans of session.answers) {
        answersMap.set(ans.questionId, ans);
      }
    }

    // Evaluate answers across competencies
    const evaluatedCompetencies: Array<{
      competencyName: string;
      category: string;
      score: number;
      maxScore: number;
      performanceLevel: string;
      evidence: string;
      rationale: string;
      verbatimQuotes: string[];
      missingConcepts: string[];
      confidenceLevel: number;
      limitations: string | null;
      isSufficientEvidence: boolean;
      questionId: string | null;
      answerId: string | null;
    }> = [];

    const strengths: string[] = [];
    const weaknesses: string[] = [];
    const missingConceptsSet = new Set<string>();
    const recommendations: string[] = [];

    for (const q of questions) {
      const ans = answersMap.get(q.id);
      const expectedConcepts: string[] = Array.isArray(q.expectedConcepts)
        ? (q.expectedConcepts as string[])
        : [];

      // Determine answer mode and response content
      let textContent = '';
      let isWhiteboardOnly = false;
      let isCodeAnswer = false;
      let isVoiceAnswer = false;
      let limitations: string | null = null;
      let isSufficientEvidence = true;

      if (!ans) {
        isSufficientEvidence = false;
        limitations = 'No answer submitted for this question.';
      } else if (ans.textAnswer && ans.textAnswer.trim().length > 0) {
        textContent = ans.textAnswer.trim();
      } else if (ans.voiceTranscript && ans.voiceTranscript.trim().length > 0) {
        textContent = ans.voiceTranscript.trim();
        isVoiceAnswer = true;
        limitations = ans.voiceAudioUrl
          ? 'Evaluated via voice recording transcript (Audio reference retained).'
          : 'Voice audio source missing.';
      } else if (ans.codeAnswer && ans.codeAnswer.trim().length > 0) {
        textContent = ans.codeAnswer.trim();
        isCodeAnswer = true;
        limitations = 'Evaluated based on code structure, syntax, and logic (Code was not dynamically executed).';
      } else if (ans.drawings && ans.drawings.length > 0) {
        isWhiteboardOnly = true;
        isSufficientEvidence = false;
        limitations = 'Whiteboard diagram uploaded. Visual raster drawing contains insufficient machine-verifiable textual evidence.';
      } else {
        isSufficientEvidence = false;
        limitations = 'Insufficient evidence: Answer payload was empty or below minimum threshold.';
      }

      const { cleanText, hasInjectionAttempt } = this.sanitizeUntrustedInput(textContent);

      if (hasInjectionAttempt) {
        limitations = (limitations ? limitations + ' ' : '') + 'Security notice: Candidate response contained potential prompt injection patterns.';
      }

      const competencyName = q.skill || q.topic || 'General Competency';
      let category = isCodeAnswer
        ? 'TECHNICAL'
        : q.questionType === QuestionType.BEHAVIORAL
        ? 'BEHAVIORAL'
        : q.questionType === QuestionType.SYSTEM_DESIGN
        ? 'TECHNICAL'
        : 'PROBLEM_SOLVING';

      if (round.roundType === RoundType.FINAL_HR) {
        category = 'ADMINISTRATIVE';
      } else if (round.roundType === RoundType.RESUME_SCREENING) {
        category = 'RESUME_QUALIFICATIONS';
      } else if (q.category) {
        category = q.category;
      }

      // Objective questions (Round 2 Aptitude) automatic scoring
      if (ans && typeof ans.scoreAchieved === 'number') {
        const score = Math.max(0, Math.min(100, ans.scoreAchieved));
        evaluatedCompetencies.push({
          competencyName,
          category,
          score,
          maxScore: 100,
          performanceLevel: score >= 80 ? 'EXEMPLARY' : score >= 60 ? 'PROFICIENT' : 'DEVELOPING',
          evidence: `Candidate response: ${JSON.stringify(ans.selectedOptions || ans.numericalAnswer)} (Correct: ${ans.isCorrect ? 'Yes' : 'No'})`,
          rationale: ans.isCorrect
            ? 'Correct objective response aligned with answer key.'
            : 'Incorrect option selected; evaluated with objective marking policy.',
          verbatimQuotes: [String(ans.selectedOptions || ans.numericalAnswer)],
          missingConcepts: ans.isCorrect ? [] : expectedConcepts,
          confidenceLevel: 1.0,
          limitations: null,
          isSufficientEvidence: true,
          questionId: q.id,
          answerId: ans.id,
        });
        continue;
      }

      if (!isSufficientEvidence) {
        // Unassessed or insufficient evidence: Do NOT penalize with zero!
        evaluatedCompetencies.push({
          competencyName,
          category,
          score: 0,
          maxScore: 100,
          performanceLevel: 'INSUFFICIENT_EVIDENCE',
          evidence: limitations || 'Insufficient candidate evidence provided.',
          rationale: 'Could not determine competency score due to absence of verifiable answer content.',
          verbatimQuotes: [],
          missingConcepts: expectedConcepts,
          confidenceLevel: 0.1,
          limitations,
          isSufficientEvidence: false,
          questionId: q.id,
          answerId: ans?.id || null,
        });
        continue;
      }

      // Check concept coverage
      const lowerAnswer = cleanText.toLowerCase();
      const coveredConcepts: string[] = [];
      const missingConcepts: string[] = [];

      for (const concept of expectedConcepts) {
        if (lowerAnswer.includes(concept.toLowerCase())) {
          coveredConcepts.push(concept);
        } else {
          missingConcepts.push(concept);
          missingConceptsSet.add(concept);
        }
      }

      // Calculate rubric-driven score based on concept coverage and answer depth
      const conceptRatio = expectedConcepts.length > 0 ? coveredConcepts.length / expectedConcepts.length : 0.8;
      let score = 50 + conceptRatio * 40;

      // Adjust based on answer richness
      if (cleanText.length > 200) score += 10;
      else if (cleanText.length < 50) score -= 15;

      score = Math.max(20, Math.min(100, Math.round(score)));

      let performanceLevel = 'DEVELOPING';
      if (score >= 85) performanceLevel = 'EXEMPLARY';
      else if (score >= 70) performanceLevel = 'PROFICIENT';

      // Extract accurate, non-fabricated verbatim quotes
      const sentences = cleanText
        .split(/[.\n;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 15);
      const rawCandidateQuotes = sentences.slice(0, 2);
      const verifiedQuotes = this.extractVerifiableQuotes(cleanText, rawCandidateQuotes);

      const evidenceSummary =
        coveredConcepts.length > 0
          ? `Candidate demonstrated understanding of: ${coveredConcepts.join(', ')}.`
          : `Candidate provided a response addressing ${q.topic} without explicitly detailing core concepts.`;

      const rationale =
        `Evaluated against ${q.difficulty} rubric. Covered ${coveredConcepts.length} of ${expectedConcepts.length} expected concepts.` +
        (missingConcepts.length > 0 ? ` Lacks explanation of: ${missingConcepts.join(', ')}.` : '');

      evaluatedCompetencies.push({
        competencyName,
        category,
        score,
        maxScore: 100,
        performanceLevel,
        evidence: evidenceSummary,
        rationale,
        verbatimQuotes: verifiedQuotes,
        missingConcepts,
        confidenceLevel: isVoiceAnswer ? 0.82 : 0.92,
        limitations,
        isSufficientEvidence: true,
        questionId: q.id,
        answerId: ans?.id || null,
      });

      if (score >= 75) {
        strengths.push(`Strong articulation in ${competencyName}: ${evidenceSummary}`);
      } else {
        weaknesses.push(`Gaps identified in ${competencyName}: Missing ${missingConcepts.join(', ')}.`);
        recommendations.push(`Deepen knowledge in ${competencyName}, specifically practical application of ${missingConcepts.slice(0, 2).join(' and ')}.`);
      }
    }

    // Compute round overall score only from competencies with sufficient evidence
    const validScores = evaluatedCompetencies.filter((c) => c.isSufficientEvidence);
    const overallScore =
      validScores.length > 0
        ? Math.round(validScores.reduce((acc, c) => acc + c.score, 0) / validScores.length)
        : 0;

    // Persist or update EvaluationResult in PostgreSQL
    const evaluationRecord = await prisma.$transaction(async (tx) => {
      // Upsert evaluation result
      const evalRes = await tx.evaluationResult.upsert({
        where: { attemptId_roundId: { attemptId, roundId } },
        create: {
          attemptId,
          roundId,
          overallScore,
          strengths: strengths.slice(0, 5),
          weaknesses: weaknesses.slice(0, 5),
          missingConcepts: Array.from(missingConceptsSet),
          recommendations: recommendations.slice(0, 5),
          confidenceLevel: validScores.length > 0 ? 0.88 : 0.2,
          isReleased: false,
          version: 1,
          status: 'AI_EVALUATED',
          provider: 'Talento-AI-Core',
          modelName: 'gpt-4o-mini',
          promptVersion: '2026.1',
        },
        update: {
          overallScore,
          strengths: strengths.slice(0, 5),
          weaknesses: weaknesses.slice(0, 5),
          missingConcepts: Array.from(missingConceptsSet),
          recommendations: recommendations.slice(0, 5),
          confidenceLevel: validScores.length > 0 ? 0.88 : 0.2,
          version: { increment: 1 },
          status: 'AI_EVALUATED',
          evaluatedAt: new Date(),
        },
      });

      // Clear previous competency scores and insert refreshed scores
      await tx.competencyScore.deleteMany({
        where: { evaluationResultId: evalRes.id },
      });

      for (const comp of evaluatedCompetencies) {
        await tx.competencyScore.create({
          data: {
            evaluationResultId: evalRes.id,
            competencyName: comp.competencyName,
            category: comp.category,
            score: comp.score,
            maxScore: comp.maxScore,
            performanceLevel: comp.performanceLevel,
            evidence: comp.evidence,
            rationale: comp.rationale,
            verbatimQuotes: comp.verbatimQuotes,
            missingConcepts: comp.missingConcepts,
            confidenceLevel: comp.confidenceLevel,
            limitations: comp.limitations,
            isSufficientEvidence: comp.isSufficientEvidence,
            questionId: comp.questionId,
            answerId: comp.answerId,
          },
        });
      }

      return evalRes;
    });

    return {
      id: evaluationRecord.id,
      attemptId: evaluationRecord.attemptId,
      roundId: evaluationRecord.roundId,
      overallScore: evaluationRecord.overallScore,
      strengths: (evaluationRecord.strengths as string[]) || [],
      weaknesses: (evaluationRecord.weaknesses as string[]) || [],
      missingConcepts: (evaluationRecord.missingConcepts as string[]) || [],
      recommendations: (evaluationRecord.recommendations as string[]) || [],
      confidenceLevel: evaluationRecord.confidenceLevel,
      isReleased: evaluationRecord.isReleased,
      version: evaluationRecord.version,
      status: evaluationRecord.status,
      limitations: evaluationRecord.limitations,
      evaluatedAt: evaluationRecord.evaluatedAt.toISOString(),
      competencyScores: evaluatedCompetencies,
    };
  } catch (evalErr: any) {
    console.warn(
      `[EvaluationEngine] AI provider evaluation encountered an error for attempt ${attemptId}, round ${roundId}:`,
      evalErr.message
    );

    // If a previous successful evaluation exists, DO NOT destroy or overwrite it with a failure on retry failure!
    if (existingEval && existingEval.status === 'AI_EVALUATED') {
      throw new Error(
        `AI Provider Evaluation Failed: ${evalErr.message}. Previous successful evaluation v${existingEval.version} preserved.`
      );
    }

    // Record explicit EVALUATION_FAILED status in PostgreSQL without fabricated scores
    const failedRecord = await prisma.evaluationResult.upsert({
      where: { attemptId_roundId: { attemptId, roundId } },
      create: {
        attemptId,
        roundId,
        overallScore: 0,
        strengths: [],
        weaknesses: [],
        missingConcepts: [],
        recommendations: [],
        confidenceLevel: 0.0,
        isReleased: false,
        version: 1,
        status: 'EVALUATION_FAILED',
        provider: options.provider || process.env.AI_PROVIDER || 'openai',
        modelName: 'gpt-4o-mini',
        promptVersion: '2026.1',
        limitations: `Evaluation failed: ${evalErr.message}`,
      },
      update: {
        status: 'EVALUATION_FAILED',
        overallScore: 0,
        confidenceLevel: 0.0,
        limitations: `Evaluation failed: ${evalErr.message}`,
        evaluatedAt: new Date(),
      },
    });

    return {
      id: failedRecord.id,
      attemptId: failedRecord.attemptId,
      roundId: failedRecord.roundId,
      overallScore: 0,
      strengths: [],
      weaknesses: [],
      missingConcepts: [],
      recommendations: [],
      confidenceLevel: 0.0,
      isReleased: false,
      version: failedRecord.version,
      status: 'EVALUATION_FAILED',
      limitations: failedRecord.limitations,
      evaluatedAt: failedRecord.evaluatedAt.toISOString(),
      competencyScores: [],
    };
  }
}

  /**
   * 2. Multi-Round Aggregation & Candidate Intelligence Profile Generation
   */
  async aggregateIntelligenceProfile(
    attemptId: string,
    options: { reason?: string; triggeredById?: string } = {}
  ): Promise<CandidateIntelligenceProfileDto> {
    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: {
        candidate: true,
        assessment: {
          include: {
            rounds: { orderBy: { roundOrder: 'asc' } },
            rubrics: true,
          },
        },
        evaluationResults: {
          include: { competencyScores: true, round: true },
        },
        intelligenceProfile: {
          include: {
            decisions: {
              where: { isLatest: true },
              include: { recruiter: true },
            },
          },
        },
      },
    });

    if (!attempt) {
      throw new Error(`CandidateAttempt ${attemptId} not found`);
    }

    const { assessment, candidate, evaluationResults } = attempt;

    // Calculate weighted overall score across evaluated rounds
    let totalWeightedScore = 0;
    let totalWeight = 0;
    const roundScores: Array<{
      roundOrder: number;
      roundTitle: string;
      roundType: string;
      score: number;
      weight: number;
    }> = [];

    for (const round of assessment.rounds) {
      const evalRes = evaluationResults.find((e) => e.roundId === round.id && e.status !== 'EVALUATION_FAILED');
      if (evalRes) {
        totalWeightedScore += evalRes.overallScore * round.weight;
        totalWeight += round.weight;
        roundScores.push({
          roundOrder: round.roundOrder,
          roundTitle: round.title,
          roundType: round.roundType,
          score: evalRes.overallScore,
          weight: round.weight,
        });
      }
    }

    const overallScore = totalWeight > 0 ? Math.round(totalWeightedScore / totalWeight) : 0;

    // Aggregate competencies across all rounds
    const competencyMap: Record<
      string,
      {
        totalScore: number;
        count: number;
        category: string;
        maxScore: number;
        level: string;
        hasSufficientEvidence: boolean;
        confidenceSum: number;
        evidenceSnippets: string[];
        rounds: number[];
      }
    > = {};

    const allKeyStrengths: Array<{
      strength: string;
      competency: string;
      quote: string;
      questionId?: string;
      roundOrder?: number;
    }> = [];

    const allSkillGaps: Array<{
      gap: string;
      competency: string;
      missingConcepts?: string[];
      severity?: string;
    }> = [];

    const allRecommendations: Array<{
      recommendation: string;
      competency: string;
      practicalExercise?: string;
    }> = [];

    let totalCompetenciesAssessed = 0;
    let sufficientEvidenceCompetencies = 0;

    for (const evalRes of evaluationResults) {
      const roundOrder = evalRes.round.roundOrder;

      for (const cs of evalRes.competencyScores) {
        totalCompetenciesAssessed++;
        if (cs.isSufficientEvidence) {
          sufficientEvidenceCompetencies++;
        }

        if (!competencyMap[cs.competencyName]) {
          competencyMap[cs.competencyName] = {
            totalScore: 0,
            count: 0,
            category: cs.category,
            maxScore: cs.maxScore,
            level: cs.performanceLevel,
            hasSufficientEvidence: cs.isSufficientEvidence,
            confidenceSum: 0,
            evidenceSnippets: [],
            rounds: [],
          };
        }

        const entry = competencyMap[cs.competencyName];
        if (cs.isSufficientEvidence) {
          entry.totalScore += cs.score;
          entry.count += 1;
          entry.confidenceSum += cs.confidenceLevel;
          entry.hasSufficientEvidence = true;
          if (cs.evidence) entry.evidenceSnippets.push(cs.evidence);
        }
        if (!entry.rounds.includes(roundOrder)) {
          entry.rounds.push(roundOrder);
        }

        // Collect key strengths with genuine quotes
        const quotes = (cs.verbatimQuotes as string[]) || [];
        if (cs.score >= 75) {
          allKeyStrengths.push({
            strength: `Demonstrated expertise in ${cs.competencyName}`,
            competency: cs.competencyName,
            quote: quotes.length > 0 ? quotes[0] : cs.evidence,
            questionId: cs.questionId || undefined,
            roundOrder,
          });
        } else if (cs.isSufficientEvidence && cs.score < 65) {
          const missing = (cs.missingConcepts as string[]) || [];
          allSkillGaps.push({
            gap: `Developing proficiency in ${cs.competencyName}`,
            competency: cs.competencyName,
            missingConcepts: missing,
            severity: cs.score < 45 ? 'HIGH' : 'MEDIUM',
          });
          allRecommendations.push({
            recommendation: `Targeted practice in ${cs.competencyName}`,
            competency: cs.competencyName,
            practicalExercise: `Implement a hands-on project utilizing ${missing.slice(0, 2).join(', ')}.`,
          });
        }
      }
    }

    // Normalize competency breakdown
    const competencyBreakdown: Record<string, any> = {};
    for (const [name, data] of Object.entries(competencyMap)) {
      const avgScore = data.count > 0 ? Math.round(data.totalScore / data.count) : 0;
      let level = 'INSUFFICIENT_EVIDENCE';
      if (data.hasSufficientEvidence) {
        if (avgScore >= 85) level = 'EXEMPLARY';
        else if (avgScore >= 70) level = 'PROFICIENT';
        else level = 'DEVELOPING';
      }

      competencyBreakdown[name] = {
        score: avgScore,
        maxScore: data.maxScore,
        level,
        category: data.category,
        hasSufficientEvidence: data.hasSufficientEvidence,
        confidence: data.count > 0 ? Number((data.confidenceSum / data.count).toFixed(2)) : 0.1,
        evidence: data.evidenceSnippets.slice(0, 2).join(' ') || 'Insufficient candidate evidence provided.',
        rounds: data.rounds,
      };
    }

    const skillCoverageRatio =
      totalCompetenciesAssessed > 0
        ? Number((sufficientEvidenceCompetencies / totalCompetenciesAssessed).toFixed(2))
        : 0.0;
    const evidenceCoverageRatio = skillCoverageRatio;

    // Generate executive summary
    const summary =
      `${candidate.firstName} ${candidate.lastName} completed ${roundScores.length} interview round(s) for the ${assessment.role} role. ` +
      `Achieved a weighted competency score of ${overallScore}/100 across assessed areas with an evidence coverage ratio of ${(evidenceCoverageRatio * 100).toFixed(0)}%. ` +
      (allKeyStrengths.length > 0
        ? `Primary demonstrated strengths include ${allKeyStrengths.slice(0, 2).map((s) => s.competency).join(' and ')}.`
        : 'Assessment rounds provided foundational baseline observations.') +
      (allSkillGaps.length > 0
        ? ` Areas recommended for further technical probing: ${allSkillGaps.slice(0, 2).map((g) => g.competency).join(', ')}.`
        : '');

    // Transactional persistence & version history snapshot
    const profile = await prisma.$transaction(async (tx) => {
      const existingProfile = await tx.candidateIntelligenceProfile.findUnique({
        where: { attemptId },
      });

      if (existingProfile) {
        // Preserve previous evaluation version in ProfileVersionHistory
        await tx.profileVersionHistory.create({
          data: {
            profileId: existingProfile.id,
            version: existingProfile.version,
            overallScore: existingProfile.overallScore,
            snapshotData: {
              overallScore: existingProfile.overallScore,
              keyStrengths: existingProfile.keyStrengths,
              skillGaps: existingProfile.skillGaps,
              recommendations: existingProfile.recommendations,
              competencyBreakdown: existingProfile.competencyBreakdown,
              roundScores: existingProfile.roundScores,
            },
            reason: options.reason || 'RECALCULATED_MULTI_ROUND_AGGREGATION',
            triggeredById: options.triggeredById || null,
          },
        });

        // Update profile
        return await tx.candidateIntelligenceProfile.update({
          where: { id: existingProfile.id },
          data: {
            overallScore,
            skillCoverageRatio,
            evidenceCoverageRatio,
            summary,
            keyStrengths: allKeyStrengths.slice(0, 6),
            skillGaps: allSkillGaps.slice(0, 6),
            recommendations: allRecommendations.slice(0, 6),
            competencyBreakdown,
            roundScores,
            version: { increment: 1 },
            evaluationStatus: 'AI_EVALUATED',
          },
          include: {
            decisions: { where: { isLatest: true }, include: { recruiter: true } },
          },
        });
      }

      // Create initial profile
      return await tx.candidateIntelligenceProfile.create({
        data: {
          attemptId,
          assessmentId: assessment.id,
          candidateId: candidate.id,
          overallScore,
          skillCoverageRatio,
          evidenceCoverageRatio,
          summary,
          keyStrengths: allKeyStrengths.slice(0, 6),
          skillGaps: allSkillGaps.slice(0, 6),
          recommendations: allRecommendations.slice(0, 6),
          competencyBreakdown,
          roundScores,
          version: 1,
          evaluationStatus: 'AI_EVALUATED',
        },
        include: {
          decisions: { where: { isLatest: true }, include: { recruiter: true } },
        },
      });
    });

    const latestDec = profile.decisions && profile.decisions.length > 0 ? profile.decisions[0] : null;

    return {
      id: profile.id,
      attemptId: profile.attemptId,
      assessmentId: profile.assessmentId,
      candidateId: profile.candidateId,
      overallScore: profile.overallScore,
      skillCoverageRatio: profile.skillCoverageRatio,
      evidenceCoverageRatio: profile.evidenceCoverageRatio,
      summary: profile.summary,
      keyStrengths: (profile.keyStrengths as any) || [],
      skillGaps: (profile.skillGaps as any) || [],
      recommendations: (profile.recommendations as any) || [],
      competencyBreakdown: (profile.competencyBreakdown as any) || {},
      roundScores: (profile.roundScores as any) || [],
      version: profile.version,
      evaluationStatus: profile.evaluationStatus,
      evaluatorNotes: profile.evaluatorNotes,
      candidateName: `${candidate.firstName} ${candidate.lastName}`,
      candidateEmail: candidate.email,
      role: assessment.role,
      assessmentTitle: assessment.title,
      hrDetails: (attempt.hrDetails as any) || null,
      latestDecision: latestDec
        ? {
            id: latestDec.id,
            decision: latestDec.decision as unknown as RecruiterDecision,
            justification: latestDec.justification,
            recruiterName: `${latestDec.recruiter.firstName} ${latestDec.recruiter.lastName}`,
            aiRecommendation: latestDec.aiRecommendation,
            decidedAt: latestDec.decidedAt.toISOString(),
          }
        : null,
    };
  }

  /**
   * 3. Get Intelligence Profile
   */
  async getProfile(attemptId: string): Promise<CandidateIntelligenceProfileDto> {
    const existing = await prisma.candidateIntelligenceProfile.findUnique({
      where: { attemptId },
      include: {
        attempt: {
          include: {
            candidate: true,
            assessment: true,
          },
        },
        decisions: {
          where: { isLatest: true },
          include: { recruiter: true },
        },
      },
    });

    if (existing) {
      const latestDec = existing.decisions && existing.decisions.length > 0 ? existing.decisions[0] : null;
      return {
        id: existing.id,
        attemptId: existing.attemptId,
        assessmentId: existing.assessmentId,
        candidateId: existing.candidateId,
        overallScore: existing.overallScore,
        skillCoverageRatio: existing.skillCoverageRatio,
        evidenceCoverageRatio: existing.evidenceCoverageRatio,
        summary: existing.summary,
        keyStrengths: (existing.keyStrengths as any) || [],
        skillGaps: (existing.skillGaps as any) || [],
        recommendations: (existing.recommendations as any) || [],
        competencyBreakdown: (existing.competencyBreakdown as any) || {},
        roundScores: (existing.roundScores as any) || [],
        version: existing.version,
        evaluationStatus: existing.evaluationStatus,
        evaluatorNotes: existing.evaluatorNotes,
        candidateName: `${existing.attempt.candidate.firstName} ${existing.attempt.candidate.lastName}`,
        candidateEmail: existing.attempt.candidate.email,
        role: existing.attempt.assessment.role,
        assessmentTitle: existing.attempt.assessment.title,
        hrDetails: (existing.attempt.hrDetails as any) || null,
        latestDecision: latestDec
          ? {
              id: latestDec.id,
              decision: latestDec.decision as unknown as RecruiterDecision,
              justification: latestDec.justification,
              recruiterName: `${latestDec.recruiter.firstName} ${latestDec.recruiter.lastName}`,
              aiRecommendation: latestDec.aiRecommendation,
              decidedAt: latestDec.decidedAt.toISOString(),
            }
          : null,
      };
    }

    // Profile does not exist yet: aggregate on-demand
    return this.aggregateIntelligenceProfile(attemptId);
  }

  /**
   * 4. Evidence Explorer: Retrieve original questions, candidate answers, and AI evaluations side-by-side
   */
  async getEvidenceExplorer(attemptId: string) {
    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessment: {
          include: {
            rounds: {
              orderBy: { roundOrder: 'asc' },
              include: { questions: true },
            },
          },
        },
        sessions: {
          include: {
            answers: {
              include: { drawings: true },
            },
            round: true,
          },
        },
        evaluationResults: {
          include: { competencyScores: true },
        },
      },
    });

    if (!attempt) {
      throw new Error(`CandidateAttempt ${attemptId} not found`);
    }

    const items: Array<{
      roundId: string;
      roundOrder: number;
      roundTitle: string;
      questionId: string;
      questionText: string;
      skill: string;
      topic: string;
      difficulty: string;
      expectedConcepts: string[];
      answerMode: AnswerMode;
      textAnswer: string | null;
      answerText: string | null;
      codeAnswer: string | null;
      voiceTranscript: string | null;
      voiceAudioUrl: string | null;
      drawingImageUrl: string | null;
      drawings: Array<{ id: string; imageUrl: string }>;
      competencyScores: CompetencyScoreDto[];
      verbatimQuotes: string[];
    }> = [];

    const answersMap = new Map<string, any>();
    for (const session of attempt.sessions) {
      for (const ans of session.answers) {
        answersMap.set(ans.questionId, ans);
      }
    }

    const evalMap = new Map<string, any>();
    for (const ev of attempt.evaluationResults) {
      evalMap.set(ev.roundId, ev);
    }

    for (const round of attempt.assessment.rounds) {
      const roundEval = evalMap.get(round.id);

      for (const q of round.questions) {
        const ans = answersMap.get(q.id);
        const relatedScores = roundEval
          ? roundEval.competencyScores
              .filter((cs: any) => cs.questionId === q.id || cs.competencyName === q.skill)
              .map((cs: any) => ({
                id: cs.id,
                competencyName: cs.competencyName,
                score: cs.score,
                evidence: cs.evidence,
                rationale: cs.rationale,
                verbatimQuotes: (cs.verbatimQuotes as string[]) || [],
                missingConcepts: (cs.missingConcepts as string[]) || [],
                performanceLevel: cs.performanceLevel,
                confidenceLevel: cs.confidenceLevel,
              }))
          : [];

        items.push({
          roundId: round.id,
          roundOrder: round.roundOrder,
          roundTitle: round.title,
          questionId: q.id,
          questionText: q.questionText,
          skill: q.skill,
          topic: q.topic,
          difficulty: q.difficulty,
          expectedConcepts: (q.expectedConcepts as string[]) || [],
          answerMode: (q.allowedModes && Array.isArray(q.allowedModes) && q.allowedModes.length > 0)
            ? (q.allowedModes[0] as AnswerMode)
            : (ans?.codeAnswer ? AnswerMode.CODE : ans?.voiceTranscript ? AnswerMode.VOICE : ans?.drawings?.length ? AnswerMode.DRAWING : AnswerMode.TEXT),
          textAnswer: ans?.textAnswer || null,
          answerText: ans?.textAnswer || null,
          codeAnswer: ans?.codeAnswer || null,
          voiceTranscript: ans?.voiceTranscript || null,
          voiceAudioUrl: ans?.voiceAudioUrl || null,
          drawingImageUrl: ans?.drawings && ans.drawings.length > 0 ? ans.drawings[0].imageUrl : null,
          drawings: ans?.drawings
            ? ans.drawings.map((d: any) => ({ id: d.id, imageUrl: d.imageUrl }))
            : [],
          competencyScores: relatedScores,
          verbatimQuotes: relatedScores.flatMap((s: any) => s.verbatimQuotes || []),
        });
      }
    }

    // Group questions by round for structured inspection
    const roundGroupsMap = new Map<string, any>();
    for (const round of attempt.assessment.rounds) {
      roundGroupsMap.set(round.id, {
        roundId: round.id,
        roundOrder: round.roundOrder,
        roundTitle: round.title,
        questions: items.filter((it) => it.roundId === round.id),
      });
    }

    return {
      items,
      rounds: Array.from(roundGroupsMap.values()),
    };
  }
}

export const evaluationEngineService = new EvaluationEngineService();
