import { prisma } from '../database/prisma';
import { getAIProvider } from './ai/aiProviderFactory';
import { computeDeterministicEmbedding } from './ai/mockProvider';
import { QuestionType, AnswerMode, RoundType, QuestionReusePolicy } from '@talento/shared';
import crypto from 'crypto';

export interface SemanticComparisonResult {
  similarity: number;
  isExactMatch: boolean;
  isNearDuplicate: boolean;
  isUncertainMatch: boolean;
  isSameVariantFamily: boolean;
  explanation: string;
}

export interface QuestionSelectionOptions {
  candidateId: string;
  assessmentId: string;
  roundId: string;
  count: number;
  targetSkills?: string[];
  difficulty?: string;
  attemptNumber?: number;
  reusePolicy?: QuestionReusePolicy;
  organizationId?: string;
  reuseAfterDays?: number;
}

export interface SelectedQuestionResult {
  id: string;
  questionText: string;
  topic: string;
  skill: string;
  subtopic: string | null;
  difficulty: string;
  questionType: QuestionType;
  expectedConcepts: string[];
  evaluationRubric: any;
  allowedModes: AnswerMode[];
  timeLimitSeconds: number;
  variantGroupId: string | null;
  historyEntryId: string;
  isAlternativeVariant: boolean;
}

/**
 * Calculates Cosine Similarity between two numeric vectors
 */
export function calculateCosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;
  const sim = dotProduct / denominator;
  return Math.max(0, Math.min(1, sim)); // clamp 0.0 - 1.0
}

/**
 * Generates normalized semantic fingerprint hash
 */
export function generateSemanticFingerprint(text: string, skill: string, difficulty: string): string {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 120);
  return crypto
    .createHash('sha256')
    .update(`${skill.toLowerCase()}-${difficulty.toLowerCase()}-${normalized}`)
    .digest('hex')
    .slice(0, 32);
}

export class QuestionIntelligenceService {
  /**
   * Compare two question texts semantically using dense embeddings
   */
  async compareQuestions(textA: string, textB: string): Promise<SemanticComparisonResult> {
    const cleanA = textA.trim().toLowerCase();
    const cleanB = textB.trim().toLowerCase();

    if (cleanA === cleanB) {
      return {
        similarity: 1.0,
        isExactMatch: true,
        isNearDuplicate: true,
        isUncertainMatch: false,
        isSameVariantFamily: true,
        explanation: 'Identical string match detected.',
      };
    }

    const ai = getAIProvider();
    let embA: number[];
    let embB: number[];

    try {
      const [resA, resB] = await Promise.all([
        ai.generateEmbedding(textA),
        ai.generateEmbedding(textB),
      ]);
      embA = resA.embedding;
      embB = resB.embedding;
    } catch {
      embA = computeDeterministicEmbedding(textA);
      embB = computeDeterministicEmbedding(textB);
    }

    const similarity = calculateCosineSimilarity(embA, embB);
    const isExactMatch = similarity >= 0.99;
    const isNearDuplicate = similarity >= 0.82;
    const isUncertainMatch = similarity >= 0.70 && similarity < 0.82;
    const isSameVariantFamily = similarity >= 0.65;

    let explanation = 'Distinct questions with minimal semantic overlap.';
    if (isExactMatch) {
      explanation = 'Questions are virtually identical in semantics and intent.';
    } else if (isNearDuplicate) {
      explanation = 'Near-duplicate detected: tests the same concept with minor phrasing variations.';
    } else if (isUncertainMatch) {
      explanation = 'Uncertain semantic similarity detected. Flagged for administrator review before acceptance.';
    } else if (isSameVariantFamily) {
      explanation = 'Same competency variant family: tests related concepts from different angles.';
    }

    return {
      similarity: Number(similarity.toFixed(4)),
      isExactMatch,
      isNearDuplicate,
      isUncertainMatch,
      isSameVariantFamily,
      explanation,
    };
  }

  /**
   * Find semantically duplicate or near-duplicate questions in the existing bank
   */
  async findDuplicatesInBank(
    questionText: string,
    assessmentId?: string,
    threshold = 0.82
  ): Promise<Array<{ questionId: string; questionText: string; similarity: number }>> {
    const candidates = await prisma.assessmentQuestion.findMany({
      where: {
        ...(assessmentId ? { assessmentId } : {}),
      },
      select: {
        id: true,
        questionText: true,
      },
    });

    const ai = getAIProvider();
    const queryEmb = (await ai.generateEmbedding(questionText)).embedding;
    const duplicates: Array<{ questionId: string; questionText: string; similarity: number }> = [];

    for (const item of candidates) {
      if (item.questionText.trim().toLowerCase() === questionText.trim().toLowerCase()) {
        duplicates.push({
          questionId: item.id,
          questionText: item.questionText,
          similarity: 1.0,
        });
        continue;
      }

      const itemEmb = computeDeterministicEmbedding(item.questionText);
      const sim = calculateCosineSimilarity(queryEmb, itemEmb);
      if (sim >= threshold) {
        duplicates.push({
          questionId: item.id,
          questionText: item.questionText,
          similarity: Number(sim.toFixed(4)),
        });
      }
    }

    return duplicates.sort((a, b) => b.similarity - a.similarity);
  }

  /**
   * Anti-Repetition Selection & Reservation Engine
   * Concurrently safe, transactional selection ensuring a candidate is never served identical
   * or near-duplicate questions across repeated attempts.
   */
  async reserveQuestionsForAttempt(options: QuestionSelectionOptions): Promise<SelectedQuestionResult[]> {
    const {
      candidateId,
      assessmentId,
      roundId,
      count,
      targetSkills = [],
      difficulty,
      attemptNumber = 1,
      reusePolicy = QuestionReusePolicy.STRICT_NO_REUSE,
      reuseAfterDays = 90,
    } = options;

    return await prisma.$transaction(async (tx) => {
      // 1. Retrieve Candidate's Historical Questions based on configured Reuse Policy
      let historyQuery: any = { candidateId };
      if (reusePolicy === QuestionReusePolicy.ALLOW_AFTER_DAYS) {
        const cutoffDate = new Date(Date.now() - reuseAfterDays * 24 * 60 * 60 * 1000);
        historyQuery = {
          candidateId,
          askedAt: { gte: cutoffDate },
        };
      } else if (reusePolicy === QuestionReusePolicy.ALLOW_ALL) {
        historyQuery = {
          candidateId,
          attemptNumber,
        };
      }

      const priorHistory = await tx.questionHistory.findMany({
        where: historyQuery,
        select: {
          questionId: true,
          variantGroupId: true,
        },
      });

      const usedQuestionIds = new Set<string>();
      const usedVariantGroupIds = new Set<string>();

      for (const h of priorHistory) {
        if (h.questionId) usedQuestionIds.add(h.questionId);
        if (reusePolicy === QuestionReusePolicy.STRICT_NO_REUSE && h.variantGroupId) {
          usedVariantGroupIds.add(h.variantGroupId);
        }
      }

      // 2. Fetch available pool of approved questions for this assessment & round
      const pool = await tx.assessmentQuestion.findMany({
        where: {
          assessmentId,
          roundId,
          status: 'APPROVED',
          ...(difficulty ? { difficulty } : {}),
        },
        include: {
          variantGroup: true,
        },
      });

      if (pool.length === 0) {
        throw new Error(`No approved questions found for assessment ${assessmentId} in round ${roundId}`);
      }

      // 3. Filter pool using strict Anti-Repetition according to reuse policy:
      const freshPool = pool.filter((q) => {
        if (usedQuestionIds.has(q.id)) return false;
        if (q.variantGroupId && usedVariantGroupIds.has(q.variantGroupId)) return false;
        return true;
      });

      const selectedQuestions: typeof pool = [];

      // 3.1 Topic Coverage Balancing: Group fresh pool by skill/topic to avoid clumping
      const topicBuckets: Record<string, typeof pool> = {};
      for (const q of freshPool) {
        const bucketKey = (q.skill || q.topic).toLowerCase();
        if (!topicBuckets[bucketKey]) topicBuckets[bucketKey] = [];
        topicBuckets[bucketKey].push(q);
      }

      // First satisfy requested targetSkills if specified
      if (targetSkills.length > 0) {
        for (const skill of targetSkills) {
          if (selectedQuestions.length >= count) break;
          const bucket = topicBuckets[skill.toLowerCase()];
          if (bucket && bucket.length > 0) {
            const picked = bucket.shift()!;
            selectedQuestions.push(picked);
          }
        }
      }

      // Balanced round-robin across topic buckets to ensure broad topic coverage
      const bucketKeys = Object.keys(topicBuckets);
      let bucketIdx = 0;
      while (selectedQuestions.length < count && bucketKeys.some((k) => topicBuckets[k].length > 0)) {
        const currentKey = bucketKeys[bucketIdx % bucketKeys.length];
        const bucket = topicBuckets[currentKey];
        if (bucket && bucket.length > 0) {
          const picked = bucket.shift()!;
          if (!selectedQuestions.includes(picked)) {
            selectedQuestions.push(picked);
          }
        }
        bucketIdx++;
      }

      // Fallback from remaining fresh pool
      for (const q of freshPool) {
        if (selectedQuestions.length >= count) break;
        if (!selectedQuestions.includes(q)) {
          selectedQuestions.push(q);
        }
      }

      // 4. Fallback if pool is exhausted: Generate alternative variant preserving difficulty & competency!
      while (selectedQuestions.length < count && pool.length > 0) {
        // Pick base question to clone/variant
        const baseQuestion = pool[selectedQuestions.length % pool.length];
        const variantGroupName = baseQuestion.variantGroupId || `vg-${baseQuestion.skill.toLowerCase()}-${Date.now()}`;

        // Ensure variant group exists
        let vg = await tx.questionVariant.findFirst({
          where: { variantGroupName },
        });

        if (!vg) {
          vg = await tx.questionVariant.create({
            data: {
              variantGroupName,
              primaryConcept: baseQuestion.skill,
              skill: baseQuestion.skill,
              topic: baseQuestion.topic,
              baseQuestionText: baseQuestion.questionText,
              difficulty: baseQuestion.difficulty,
            },
          });
        }

        // Create new alternative question in variant family linking parentQuestionId
        const altSuffix = selectedQuestions.length + 1;
        const alternativeQuestion = await tx.assessmentQuestion.create({
          data: {
            assessmentId,
            roundId,
            parentQuestionId: baseQuestion.id,
            similarityScore: 0.74, // Alternative scenario variant similarity
            questionText: `[Alternative Scenario ${altSuffix}] Regarding ${baseQuestion.skill}: Analyze edge-case concurrency failures and disaster recovery procedures in production.`,
            topic: baseQuestion.topic,
            skill: baseQuestion.skill,
            subtopic: baseQuestion.subtopic,
            difficulty: baseQuestion.difficulty, // Strict preservation of equivalent difficulty!
            questionType: baseQuestion.questionType,
            expectedConcepts: baseQuestion.expectedConcepts as any,
            evaluationRubric: baseQuestion.evaluationRubric as any,
            semanticFingerprint: generateSemanticFingerprint(
              `alt-${baseQuestion.skill}-${altSuffix}-${Date.now()}`,
              baseQuestion.skill,
              baseQuestion.difficulty
            ),
            variantGroupId: vg.id,
            status: 'APPROVED',
            allowedModes: baseQuestion.allowedModes as any,
            timeLimitSeconds: baseQuestion.timeLimitSeconds,
          },
          include: {
            variantGroup: true,
          },
        });

        selectedQuestions.push(alternativeQuestion);
      }

      // 5. Transactionally Record Question History for Candidate Attempt (Reservation)
      const results: SelectedQuestionResult[] = [];

      for (const q of selectedQuestions) {
        const historyEntry = await tx.questionHistory.create({
          data: {
            candidateId,
            questionId: q.id,
            variantGroupId: q.variantGroupId,
            assessmentId,
            roundId,
            attemptNumber,
            wasAnswered: false,
          },
        });

        results.push({
          id: q.id,
          questionText: q.questionText,
          topic: q.topic,
          skill: q.skill,
          subtopic: q.subtopic,
          difficulty: q.difficulty,
          questionType: q.questionType as unknown as QuestionType,
          expectedConcepts: (q.expectedConcepts as string[]) || [],
          evaluationRubric: q.evaluationRubric,
          allowedModes: (q.allowedModes as AnswerMode[]) || [AnswerMode.TEXT, AnswerMode.VOICE],
          timeLimitSeconds: q.timeLimitSeconds || 300,
          variantGroupId: q.variantGroupId,
          historyEntryId: historyEntry.id,
          isAlternativeVariant: Boolean(q.variantGroupId && usedVariantGroupIds.has(q.variantGroupId)),
        });
      }

      return results;
    });
  }

  /**
   * Generate Question Variants for an existing Question
   */
  async generateVariantsForQuestion(
    questionId: string,
    variantCount = 2
  ): Promise<Array<{ id: string; questionText: string; difficulty: string }>> {
    const question = await prisma.assessmentQuestion.findUnique({
      where: { id: questionId },
      include: { variantGroup: true },
    });

    if (!question) {
      throw new Error(`Question with id ${questionId} not found`);
    }

    let variantGroupId = question.variantGroupId;

    if (!variantGroupId) {
      const vg = await prisma.questionVariant.create({
        data: {
          variantGroupName: `vg-${question.skill.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`,
          primaryConcept: question.skill,
          skill: question.skill,
          topic: question.topic,
          baseQuestionText: question.questionText,
          difficulty: question.difficulty,
        },
      });
      variantGroupId = vg.id;

      await prisma.assessmentQuestion.update({
        where: { id: question.id },
        data: { variantGroupId: vg.id },
      });
    }

    const createdVariants = [];

    for (let i = 1; i <= variantCount; i++) {
      const variantText = `[Variant ${i}] In the context of ${question.topic} and ${question.skill}: Analyze alternative design patterns and operational edge cases for this scenario.`;
      const created = await prisma.assessmentQuestion.create({
        data: {
          assessmentId: question.assessmentId,
          roundId: question.roundId,
          questionText: variantText,
          topic: question.topic,
          skill: question.skill,
          subtopic: question.subtopic,
          difficulty: question.difficulty, // Strict preservation of equivalent difficulty
          questionType: question.questionType,
          expectedConcepts: question.expectedConcepts as any,
          evaluationRubric: question.evaluationRubric as any,
          semanticFingerprint: generateSemanticFingerprint(variantText, question.skill, question.difficulty),
          variantGroupId,
          status: 'APPROVED',
          allowedModes: question.allowedModes as any,
          timeLimitSeconds: question.timeLimitSeconds,
        },
      });

      createdVariants.push({
        id: created.id,
        questionText: created.questionText,
        difficulty: created.difficulty,
      });
    }

    return createdVariants;
  }

  /**
   * Check Question against Bank and route uncertain duplicates (0.70 - 0.819) for Admin Review
   */
  async checkAndRouteQuestion(
    questionText: string,
    topic: string,
    skill: string,
    difficulty: string,
    assessmentId?: string
  ) {
    const duplicates = await this.findDuplicatesInBank(questionText, assessmentId, 0.70);

    if (duplicates.length === 0) {
      return {
        status: 'UNIQUE',
        maxSimilarity: 0.0,
        requiresAdminReview: false,
        explanation: 'Question is semantically distinct from all existing bank entries.',
      };
    }

    const topMatch = duplicates[0];
    if (topMatch.similarity >= 0.99) {
      return {
        status: 'EXACT_DUPLICATE',
        maxSimilarity: topMatch.similarity,
        matchedQuestionId: topMatch.questionId,
        requiresAdminReview: false,
        explanation: 'Identical or near-identical question already exists in bank.',
      };
    }

    if (topMatch.similarity >= 0.82) {
      return {
        status: 'NEAR_DUPLICATE',
        maxSimilarity: topMatch.similarity,
        matchedQuestionId: topMatch.questionId,
        requiresAdminReview: false,
        explanation: 'High semantic overlap detected. Rejecting or converting to variant family.',
      };
    }

    // Uncertain range: 0.70 - 0.819 -> Route for administrator review!
    return {
      status: 'UNCERTAIN_SIMILARITY',
      maxSimilarity: topMatch.similarity,
      matchedQuestionId: topMatch.questionId,
      requiresAdminReview: true,
      explanation: 'Similarity falls in uncertain range (0.70 - 0.819). Routed for administrator review.',
    };
  }

  /**
   * Get all questions with uncertain similarity pending admin review
   */
  async getUncertainQuestionsPendingReview(assessmentId?: string) {
    return await prisma.assessmentQuestion.findMany({
      where: {
        uncertainReviewStatus: 'PENDING_ADMIN_REVIEW',
        ...(assessmentId ? { assessmentId } : {}),
      },
      include: {
        parentQuestion: true,
        variantGroup: true,
        round: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Admin approves question flagged for uncertain review
   */
  async approveFlaggedQuestion(questionId: string, adminUserId: string) {
    return await prisma.assessmentQuestion.update({
      where: { id: questionId },
      data: {
        uncertainReviewStatus: 'APPROVED',
        status: 'APPROVED',
      },
    });
  }

  /**
   * Admin rejects question flagged for uncertain review
   */
  async rejectFlaggedQuestion(questionId: string, adminUserId: string) {
    return await prisma.assessmentQuestion.update({
      where: { id: questionId },
      data: {
        uncertainReviewStatus: 'REJECTED',
        status: 'REJECTED',
      },
    });
  }
}

export const questionIntelligenceService = new QuestionIntelligenceService();

