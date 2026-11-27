import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { sendSuccess, sendError } from '../utils/response';
import {
  QuestionType,
  AnswerMode,
  RoundType,
} from '@talento/shared';
import {
  questionIntelligenceService,
  generateSemanticFingerprint,
} from '../services/questionIntelligence.service';
import { getAIProvider } from '../services/ai/aiProviderFactory';
import { analyzeResumeWithAI } from '../services/resumeParser';

// Validation Schemas
const generateTopicQuestionsSchema = z.object({
  assessmentId: z.string().uuid(),
  roundId: z.string().uuid().optional(),
  topic: z.string().min(2),
  role: z.string().min(2),
  skills: z.array(z.string()).default([]),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Expert Architecture']).default('Intermediate'),
  count: z.number().int().min(1).max(10).default(3),
  roundType: z.nativeEnum(RoundType).optional(),
});

const generateResumeQuestionsSchema = z.object({
  assessmentId: z.string().uuid(),
  roundId: z.string().uuid().optional(),
  resumeText: z.string().min(50),
  jobDescription: z.string().default(''),
  requiredSkills: z.array(z.string()).default([]),
});

const createQuestionSchema = z.object({
  assessmentId: z.string().uuid(),
  roundId: z.string().uuid(),
  questionText: z.string().min(10),
  topic: z.string().min(2),
  skill: z.string().min(2),
  subtopic: z.string().optional(),
  difficulty: z.string().default('Intermediate'),
  questionType: z.nativeEnum(QuestionType).default(QuestionType.THEORETICAL),
  expectedConcepts: z.array(z.string()).min(1),
  options: z.array(z.string()).optional(),
  correctAnswers: z.array(z.string()).optional(),
  negativeMarking: z.number().optional(),
  category: z.string().optional(),
  evaluationRubric: z.object({
    excellent: z.string(),
    good: z.string(),
    inadequate: z.string(),
  }).optional(),
  allowedModes: z.array(z.nativeEnum(AnswerMode)).default([AnswerMode.TEXT, AnswerMode.VOICE]),
  timeLimitSeconds: z.number().int().min(60).max(1800).default(300),
});

const updateQuestionSchema = z.object({
  questionText: z.string().min(10).optional(),
  topic: z.string().min(2).optional(),
  skill: z.string().min(2).optional(),
  subtopic: z.string().optional().nullable(),
  difficulty: z.string().optional(),
  questionType: z.nativeEnum(QuestionType).optional(),
  expectedConcepts: z.array(z.string()).optional(),
  evaluationRubric: z.any().optional(),
  allowedModes: z.array(z.nativeEnum(AnswerMode)).optional(),
  timeLimitSeconds: z.number().int().optional(),
  status: z.enum(['APPROVED', 'DRAFT', 'REJECTED', 'ARCHIVED']).optional(),
});

const detectDuplicatesSchema = z.object({
  questionText: z.string().min(10),
  assessmentId: z.string().uuid().optional(),
  threshold: z.number().min(0.5).max(1.0).default(0.82),
});

const reserveForAttemptSchema = z.object({
  candidateId: z.string().uuid(),
  assessmentId: z.string().uuid(),
  roundId: z.string().uuid(),
  count: z.number().int().min(1).max(20).default(3),
  targetSkills: z.array(z.string()).optional(),
  difficulty: z.string().optional(),
  attemptNumber: z.number().int().min(1).default(1),
});

// 1. Generate Questions from Topic via AI
export async function generateTopicQuestions(req: Request, res: Response): Promise<void> {
  const parseResult = generateTopicQuestionsSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const { assessmentId, roundId, topic, role, skills, difficulty, count, roundType } = parseResult.data;

  // Verify assessment exists
  const assessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    include: { rounds: true },
  });

  if (!assessment) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  // Determine target round
  let targetRound = assessment.rounds.find((r) => r.id === roundId);
  if (!targetRound) {
    if (roundType) {
      targetRound = assessment.rounds.find((r) => r.roundType === roundType);
    }
    if (!targetRound && assessment.rounds.length > 0) {
      targetRound = assessment.rounds[0];
    }
  }

  if (!targetRound) {
    sendError(res, 'No suitable round found for assessment', 400);
    return;
  }

  const ai = getAIProvider();
  const prompt = `Generate ${count} high-quality interview questions for the role "${role}" on topic "${topic}".
Round Type: ${targetRound.roundType}
Difficulty: ${difficulty}
Required Skills: ${skills.join(', ')}

Return a structured JSON with:
questions: array of objects {
  questionText: string,
  topic: string,
  skill: string,
  subtopic: string,
  difficulty: string,
  questionType: 'THEORETICAL' | 'SCENARIO_BASED' | 'PRACTICAL_CODING' | 'SYSTEM_DESIGN' | 'BEHAVIORAL',
  expectedConcepts: string[],
  evaluationRubric: { excellent: string, good: string, inadequate: string },
  suggestedAnswerIndicators: string[],
  timeLimitSeconds: number,
  allowedModes: ('TEXT' | 'CODE' | 'VOICE' | 'DRAWING')[]
}`;

  const generatedQuestionsSchema = z.object({
    questions: z.array(
      z.object({
        questionText: z.string(),
        topic: z.string(),
        skill: z.string(),
        subtopic: z.string().optional(),
        difficulty: z.string(),
        questionType: z.string(),
        expectedConcepts: z.array(z.string()),
        options: z.array(z.string()).optional(),
        correctAnswers: z.array(z.string()).optional(),
        negativeMarking: z.number().optional(),
        category: z.string().optional(),
        evaluationRubric: z.any().optional(),
        suggestedAnswerIndicators: z.array(z.string()).optional(),
        timeLimitSeconds: z.number().default(300),
        allowedModes: z.array(z.string()).default(['TEXT', 'VOICE']),
      })
    ),
  });

  let generatedList;
  try {
    const aiResult = await ai.generateStructured(prompt, generatedQuestionsSchema);
    generatedList = aiResult.data.questions;
  } catch (err: any) {
    console.warn('[generateTopicQuestions] AI generation fallback:', err?.message);
    // Fallback template questions
    generatedList = [
      {
        questionText: `Discuss your approach to optimizing performance and diagnosing production bottlenecks in ${topic} for a ${role} role.`,
        topic,
        skill: skills[0] || topic,
        subtopic: 'Architecture & Scalability',
        difficulty,
        questionType: 'SCENARIO_BASED',
        expectedConcepts: ['Profiling', 'Query optimization', 'Caching strategies'],
        evaluationRubric: {
          excellent: 'Produces systematic diagnostic methodology with concrete tooling examples.',
          good: 'Explains standard monitoring and remediation steps.',
          inadequate: 'Fails to explain root-cause isolation.',
        },
        timeLimitSeconds: 300,
        allowedModes: ['TEXT', 'VOICE'],
      },
    ];
  }

  // Persist generated questions into PostgreSQL
  const savedQuestions = [];
  for (const q of generatedList) {
    const semanticFingerprint = generateSemanticFingerprint(q.questionText, q.skill, q.difficulty);

    // Create or find variant group
    const vg = await prisma.questionVariant.create({
      data: {
        variantGroupName: `vg-${q.skill.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`,
        primaryConcept: q.skill,
        skill: q.skill,
        topic: q.topic,
        baseQuestionText: q.questionText,
        difficulty: q.difficulty,
      },
    });

    const saved = await prisma.assessmentQuestion.create({
      data: {
        assessmentId,
        roundId: targetRound.id,
        questionText: q.questionText,
        topic: q.topic,
        skill: q.skill,
        subtopic: q.subtopic || null,
        difficulty: q.difficulty,
        questionType: (q.questionType as QuestionType) || QuestionType.THEORETICAL,
        expectedConcepts: q.expectedConcepts,
        evaluationRubric: q.evaluationRubric || null,
        semanticFingerprint,
        variantGroupId: vg.id,
        status: 'APPROVED',
        options: ((q as any).options as any) || undefined,
        correctAnswers: ((q as any).correctAnswers as any) || undefined,
        negativeMarking: (q as any).negativeMarking || 0.0,
        category: (q as any).category || null,
        allowedModes: q.allowedModes as any,
        timeLimitSeconds: q.timeLimitSeconds,
      },
    });

    savedQuestions.push(saved);
  }

  sendSuccess(res, savedQuestions, 201);
}

// 2. Generate Verification Questions from Resume
export async function generateResumeQuestions(req: Request, res: Response): Promise<void> {
  const parseResult = generateResumeQuestionsSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const { assessmentId, roundId, resumeText, jobDescription, requiredSkills } = parseResult.data;

  const assessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    include: { rounds: true },
  });

  if (!assessment) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  const analysis = await analyzeResumeWithAI(resumeText, jobDescription, requiredSkills);
  const questionsToSave = analysis.verificationQuestions || [];

  const savedQuestions = [];
  for (const q of questionsToSave) {
    // Map round
    const matchingRound = assessment.rounds.find((r) => r.roundType === q.roundType) || assessment.rounds[0];
    if (!matchingRound) continue;

    const semanticFingerprint = generateSemanticFingerprint(q.questionText, q.skill, q.difficulty);

    const vg = await prisma.questionVariant.create({
      data: {
        variantGroupName: `vg-resume-${q.skill.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`,
        primaryConcept: q.skill,
        skill: q.skill,
        topic: q.topic,
        baseQuestionText: q.questionText,
        difficulty: q.difficulty,
      },
    });

    const saved = await prisma.assessmentQuestion.create({
      data: {
        assessmentId,
        roundId: roundId || matchingRound.id,
        questionText: q.questionText,
        topic: q.topic,
        skill: q.skill,
        subtopic: q.subtopic || null,
        difficulty: q.difficulty,
        questionType: q.questionType,
        expectedConcepts: q.expectedConcepts,
        evaluationRubric: q.evaluationRubric,
        semanticFingerprint,
        variantGroupId: vg.id,
        status: 'APPROVED',
        options: ((q as any).options as any) || undefined,
        correctAnswers: ((q as any).correctAnswers as any) || undefined,
        negativeMarking: (q as any).negativeMarking || 0.0,
        category: (q as any).category || null,
        allowedModes: q.allowedModes as any,
        timeLimitSeconds: q.timeLimitSeconds,
      },
    });

    savedQuestions.push(saved);
  }

  sendSuccess(
    res,
    {
      resumeAnalysis: {
        candidateInfo: analysis.candidateInfo,
        skills: analysis.skills,
        experienceYears: analysis.experienceYears,
        skillGaps: analysis.skillGaps,
        hasAdversarialInjectionAttempt: analysis.hasAdversarialInjectionAttempt,
        securityNotice: analysis.securityNotice,
      },
      questions: savedQuestions,
    },
    201
  );
}

// 3. List Questions with Filters
export async function getQuestions(req: Request, res: Response): Promise<void> {
  const {
    assessmentId,
    roundId,
    skill,
    difficulty,
    status,
    search,
    page = '1',
    limit = '50',
  } = req.query;

  const where: any = {};
  if (assessmentId) where.assessmentId = assessmentId as string;
  if (roundId) where.roundId = roundId as string;
  if (skill) where.skill = { contains: skill as string, mode: 'insensitive' };
  if (difficulty) where.difficulty = difficulty as string;
  if (status) where.status = status as string;
  if (search) {
    where.OR = [
      { questionText: { contains: search as string, mode: 'insensitive' } },
      { topic: { contains: search as string, mode: 'insensitive' } },
      { skill: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  const p = parseInt(page as string, 10) || 1;
  const l = parseInt(limit as string, 10) || 50;

  const [total, questions] = await Promise.all([
    prisma.assessmentQuestion.count({ where }),
    prisma.assessmentQuestion.findMany({
      where,
      skip: (p - 1) * l,
      take: l,
      orderBy: { createdAt: 'desc' },
      include: {
        round: { select: { id: true, roundOrder: true, roundType: true, title: true } },
        variantGroup: { select: { id: true, variantGroupName: true } },
      },
    }),
  ]);

  sendSuccess(res, questions, 200, { total, page: p, limit: l });
}

// 4. Get Question Details
export async function getQuestionById(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const question = await prisma.assessmentQuestion.findUnique({
    where: { id },
    include: {
      round: true,
      variantGroup: {
        include: {
          questions: {
            where: { id: { not: id } },
            select: { id: true, questionText: true, difficulty: true, status: true },
          },
        },
      },
      history: {
        select: { id: true, candidateId: true, attemptNumber: true, askedAt: true },
      },
    },
  });

  if (!question) {
    sendError(res, 'Question not found', 404);
    return;
  }

  sendSuccess(res, question, 200);
}

// 5. Create Manual Question
export async function createQuestion(req: Request, res: Response): Promise<void> {
  const parseResult = createQuestionSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const {
    assessmentId,
    roundId,
    questionText,
    topic,
    skill,
    subtopic,
    difficulty,
    questionType,
    expectedConcepts,
    options,
    correctAnswers,
    negativeMarking,
    category,
    evaluationRubric,
    allowedModes,
    timeLimitSeconds,
  } = parseResult.data;

  const semanticFingerprint = generateSemanticFingerprint(questionText, skill, difficulty);

  const vg = await prisma.questionVariant.create({
    data: {
      variantGroupName: `vg-${skill.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`,
      primaryConcept: skill,
      skill,
      topic,
      baseQuestionText: questionText,
      difficulty,
    },
  });

  const question = await prisma.assessmentQuestion.create({
    data: {
      assessmentId,
      roundId,
      questionText,
      topic,
      skill,
      subtopic: subtopic || null,
      difficulty,
      questionType,
      expectedConcepts,
      options: (options as any) || undefined,
      correctAnswers: (correctAnswers as any) || undefined,
      negativeMarking: negativeMarking || 0.0,
      category: category || null,
      evaluationRubric: (evaluationRubric as any) || undefined,
      semanticFingerprint,
      variantGroupId: vg.id,
      status: 'APPROVED',
      allowedModes,
      timeLimitSeconds,
    },
  });

  sendSuccess(res, question, 201);
}

// 6. Update Question
export async function updateQuestion(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const parseResult = updateQuestionSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const existing = await prisma.assessmentQuestion.findUnique({ where: { id } });
  if (!existing) {
    sendError(res, 'Question not found', 404);
    return;
  }

  const updated = await prisma.assessmentQuestion.update({
    where: { id },
    data: parseResult.data as any,
  });

  sendSuccess(res, updated, 200);
}

// 7. Approve Question
export async function approveQuestion(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const updated = await prisma.assessmentQuestion.update({
    where: { id },
    data: { status: 'APPROVED' },
  });
  sendSuccess(res, updated, 200);
}

// 8. Reject Question
export async function rejectQuestion(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const updated = await prisma.assessmentQuestion.update({
    where: { id },
    data: { status: 'REJECTED' },
  });
  sendSuccess(res, updated, 200);
}

// 9. Archive Question
export async function archiveQuestion(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const updated = await prisma.assessmentQuestion.update({
    where: { id },
    data: { status: 'ARCHIVED' },
  });
  sendSuccess(res, updated, 200);
}

// 10. Generate Variants for Question
export async function generateQuestionVariants(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const count = parseInt((req.body.count as string) || '2', 10);

  try {
    const variants = await questionIntelligenceService.generateVariantsForQuestion(id, count);
    sendSuccess(res, variants, 201);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to generate variants', 400);
  }
}

// 11. Detect Semantic Duplicates
export async function detectDuplicates(req: Request, res: Response): Promise<void> {
  const parseResult = detectDuplicatesSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const { questionText, assessmentId, threshold } = parseResult.data;
  const duplicates = await questionIntelligenceService.findDuplicatesInBank(questionText, assessmentId, threshold);

  sendSuccess(
    res,
    {
      queryText: questionText,
      duplicatesFound: duplicates.length,
      isNearDuplicate: duplicates.length > 0 && duplicates[0].similarity >= 0.82,
      matches: duplicates,
    },
    200
  );
}

// 12. Reserve Questions for Attempt (Anti-Repetition Transaction)
export async function reserveQuestionsForAttempt(req: Request, res: Response): Promise<void> {
  const parseResult = reserveForAttemptSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  try {
    const questions = await questionIntelligenceService.reserveQuestionsForAttempt(parseResult.data);
    sendSuccess(res, questions, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to reserve questions', 400);
  }
}

// 13. Check and Route Question (Uncertain similarity routing)
export async function checkAndRouteQuestion(req: Request, res: Response): Promise<void> {
  const { questionText, topic, skill, difficulty, assessmentId } = req.body;
  if (!questionText || !topic || !skill) {
    sendError(res, 'questionText, topic, and skill are required', 422);
    return;
  }

  try {
    const result = await questionIntelligenceService.checkAndRouteQuestion(
      questionText,
      topic,
      skill,
      difficulty || 'Intermediate',
      assessmentId
    );
    sendSuccess(res, result, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to check question routing', 400);
  }
}

// 14. Get Questions with Uncertain Similarity Pending Review
export async function getPendingReviewQuestions(req: Request, res: Response): Promise<void> {
  const assessmentId = req.query.assessmentId as string | undefined;
  try {
    const questions = await questionIntelligenceService.getUncertainQuestionsPendingReview(assessmentId);
    sendSuccess(res, questions, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to retrieve pending questions', 400);
  }
}

// 15. Admin approves flagged uncertain question
export async function approveFlaggedQuestion(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const adminUserId = (req as any).user?.userId || 'system-admin';
  try {
    const question = await questionIntelligenceService.approveFlaggedQuestion(id, adminUserId);
    sendSuccess(res, question, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to approve flagged question', 400);
  }
}

// 16. Admin rejects flagged uncertain question
export async function rejectFlaggedQuestion(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const adminUserId = (req as any).user?.userId || 'system-admin';
  try {
    const question = await questionIntelligenceService.rejectFlaggedQuestion(id, adminUserId);
    sendSuccess(res, question, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to reject flagged question', 400);
  }
}

