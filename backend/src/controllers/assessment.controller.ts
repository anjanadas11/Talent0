import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { sendSuccess, sendError } from '../utils/response';
import {
  AssessmentStatus,
  RoundType,
  QuestionType,
  AnswerMode,
  UserRole,
} from '@talento/shared';
import {
  extractTextFromFile,
  parseResumeText,
  analyzeResumeAndGenerateQuestions,
} from '../services/resumeParser';

// Validation Schemas
const roundConfigSchema = z.object({
  roundOrder: z.number().int().min(1),
  roundType: z.nativeEnum(RoundType),
  title: z.string().min(1, 'Round title is required'),
  description: z.string().optional(),
  timerMinutes: z.number().int().min(5).max(180),
  questionCount: z.number().int().min(1).max(20),
  passingScore: z.number().min(0).max(100),
  weight: z.number().min(0).max(100),
  isMandatory: z.boolean().default(true),
  mustPassToContinue: z.boolean().default(false),
  allowedAnswerModes: z.array(z.nativeEnum(AnswerMode)).min(1),
});

const createTopicAssessmentSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  role: z.string().min(2, 'Job role is required'),
  topic: z.string().min(2, 'Topic is required'),
  jobDescription: z.string().optional(),
  requiredSkills: z.array(z.string()).min(1, 'At least one skill is required'),
  experienceLevel: z.string().min(1, 'Experience level is required'),
  difficulty: z.string().min(1, 'Difficulty is required'),
  durationMinutes: z.number().int().min(10).max(300).default(60),
  totalRounds: z.literal(6).default(6),
  rounds: z.array(roundConfigSchema).optional(),
});

export const STANDARDIZED_SIX_ROUND_TYPES = [
  RoundType.RESUME_SCREENING,
  RoundType.APTITUDE_ASSESSMENT,
  RoundType.TECHNICAL_INTERVIEW,
  RoundType.BEHAVIORAL_INTERVIEW,
  RoundType.MANAGERIAL_PRACTICAL,
  RoundType.FINAL_HR,
];

// Standardized Six-Round AI Recruitment Framework Configuration
export function getStandardSixRounds(topic: string, role: string) {
  return [
    {
      roundOrder: 1,
      roundType: RoundType.RESUME_SCREENING,
      title: 'Resume Screening',
      description: `Evaluation of candidate educational qualifications, work experience, and job description compatibility for ${role}.`,
      timerMinutes: 15,
      questionCount: 3,
      passingScore: 65,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    },
    {
      roundOrder: 2,
      roundType: RoundType.APTITUDE_ASSESSMENT,
      title: 'Aptitude / Assessment Round',
      description: 'Objective evaluation of logical reasoning, quantitative calculation, verbal ability, and data interpretation.',
      timerMinutes: 20,
      questionCount: 5,
      passingScore: 70,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      allowedAnswerModes: [AnswerMode.TEXT],
    },
    {
      roundOrder: 3,
      roundType: RoundType.TECHNICAL_INTERVIEW,
      title: 'Technical Interview',
      description: `Deep technical evaluation on ${topic}, algorithms, coding exercises, debugging, and system architecture.`,
      timerMinutes: 30,
      questionCount: 4,
      passingScore: 70,
      weight: 25,
      isMandatory: true,
      mustPassToContinue: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.CODE, AnswerMode.DRAWING],
    },
    {
      roundOrder: 4,
      roundType: RoundType.BEHAVIORAL_INTERVIEW,
      title: 'AI / HR Behavioral Interview',
      description: 'STAR-based conversational interview evaluating communication, teamwork, adaptability, and workplace readiness.',
      timerMinutes: 20,
      questionCount: 3,
      passingScore: 70,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    },
    {
      roundOrder: 5,
      roundType: RoundType.MANAGERIAL_PRACTICAL,
      title: 'Managerial / Practical Round',
      description: 'Real-world practical scenarios, leadership, technical decision-making, risk management, and prioritization.',
      timerMinutes: 25,
      questionCount: 3,
      passingScore: 70,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE, AnswerMode.DRAWING],
    },
    {
      roundOrder: 6,
      roundType: RoundType.FINAL_HR,
      title: 'Final HR Round',
      description: 'Employment expectations, compensation details, availability, notice period, and recruiter evaluation.',
      timerMinutes: 15,
      questionCount: 3,
      passingScore: 60,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    },
  ];
}

// Alias for backwards compatibility
export const getDefaultRounds = getStandardSixRounds;

// 1. Create Topic-Based Assessment
export async function createTopicAssessment(req: Request, res: Response): Promise<void> {
  const parseResult = createTopicAssessmentSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed: Assessments strictly require totalRounds: 6 under the Standardized Six-Round Framework', 422, parseResult.error.format());
    return;
  }

  const {
    title,
    role,
    topic,
    jobDescription,
    requiredSkills,
    experienceLevel,
    difficulty,
    durationMinutes,
    totalRounds,
    rounds,
  } = parseResult.data;

  const orgId = req.user?.organizationId;
  const userId = req.user?.userId;

  if (!orgId || !userId) {
    sendError(res, 'User organization context missing', 400);
    return;
  }

  const selectedRounds = rounds && rounds.length > 0 ? rounds : getStandardSixRounds(topic, role);

  // Validate standardized six-round structural rules strictly
  if (selectedRounds.length !== 6) {
    sendError(res, 'The standardized recruitment framework strictly requires exactly six rounds.', 422);
    return;
  }

  for (let i = 0; i < 6; i++) {
    if (selectedRounds[i].roundOrder !== i + 1) {
      sendError(res, `Invalid round order: round ${i + 1} must have roundOrder ${i + 1}`, 422);
      return;
    }
    if (selectedRounds[i].roundType !== STANDARDIZED_SIX_ROUND_TYPES[i]) {
      sendError(res, `Standardized six-round sequence violation: round ${i + 1} must be ${STANDARDIZED_SIX_ROUND_TYPES[i]}`, 422);
      return;
    }
  }

  // Validate weights sum to 100
  const totalWeight = selectedRounds.reduce((acc, r) => acc + r.weight, 0);
  if (Math.abs(totalWeight - 100) > 0.5) {
    sendError(res, `Total round weights must equal 100% (currently ${totalWeight}%)`, 422);
    return;
  }

  const assessment = await prisma.$transaction(async (tx) => {
    const created = await tx.assessment.create({
      data: {
        organizationId: orgId,
        createdById: userId,
        title,
        role,
        topic,
        jobDescription: jobDescription || null,
        requiredSkills,
        experienceLevel,
        difficulty,
        durationMinutes,
        totalRounds: selectedRounds.length,
        status: AssessmentStatus.DRAFT,
      },
    });

    for (const r of selectedRounds) {
      const createdRound = await tx.assessmentRound.create({
        data: {
          assessmentId: created.id,
          roundOrder: r.roundOrder,
          roundType: r.roundType,
          title: r.title,
          description: r.description || null,
          timerMinutes: r.timerMinutes,
          questionCount: r.questionCount,
          passingScore: r.passingScore,
          weight: r.weight,
          isMandatory: r.isMandatory,
          mustPassToContinue: r.mustPassToContinue,
          allowedAnswerModes: r.allowedAnswerModes,
        },
      });

      // Seed initial starter questions for the round
      await tx.assessmentQuestion.create({
        data: {
          assessmentId: created.id,
          roundId: createdRound.id,
          questionText: `Discuss your approach to solving problems in ${topic} with focus on practical scenarios.`,
          topic,
          skill: requiredSkills[0] || topic,
          difficulty,
          questionType: QuestionType.THEORETICAL,
          expectedConcepts: ['Problem formulation', 'Edge cases', 'Scalability'],
          semanticFingerprint: `${topic.toLowerCase()}-intro-q1`,
          allowedModes: r.allowedAnswerModes,
          timeLimitSeconds: Math.floor((r.timerMinutes * 60) / r.questionCount),
        },
      });
    }

    // Audit log
    await tx.auditLog.create({
      data: {
        organizationId: orgId,
        userId,
        action: 'ASSESSMENT_CREATED_TOPIC',
        resourceType: 'Assessment',
        resourceId: created.id,
        details: { title, role, topic, roundsCount: selectedRounds.length },
      },
    });

    return created;
  });

  const fullAssessment = await prisma.assessment.findUnique({
    where: { id: assessment.id },
    include: {
      rounds: {
        orderBy: { roundOrder: 'asc' },
        include: { questions: true },
      },
      createdBy: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
    },
  });

  sendSuccess(res, fullAssessment, 201);
}

// 2. Parse Resume Preview Only (Before final assessment creation)
export async function parseResumePreview(req: Request, res: Response): Promise<void> {
  if (!req.file) {
    sendError(res, 'No resume file uploaded. Please provide a PDF or DOCX file.', 400);
    return;
  }

  try {
    const rawText = await extractTextFromFile(req.file.path);
    const targetRole = req.body?.targetRole || req.body?.role;
    const parsed = await analyzeResumeAndGenerateQuestions(rawText, targetRole);
    sendSuccess(res, parsed);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to parse resume document';
    sendError(res, msg, 422);
  }
}

// 2b. Explicit Gemini AI Resume Analysis and Skill Questions Generator
export async function analyzeResumeQuestions(req: Request, res: Response): Promise<void> {
  if (!req.file) {
    sendError(res, 'No resume file uploaded. Please provide a PDF or DOCX file.', 400);
    return;
  }

  try {
    const rawText = await extractTextFromFile(req.file.path);
    const targetRole = req.body?.targetRole || req.body?.role;
    const analysis = await analyzeResumeAndGenerateQuestions(rawText, targetRole);
    sendSuccess(res, analysis);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to analyze resume with Gemini AI';
    sendError(res, msg, 422);
  }
}

// 3. Create Resume-Based Assessment
export async function createResumeAssessment(req: Request, res: Response): Promise<void> {
  if (!req.file) {
    sendError(res, 'Resume file is required (PDF or DOCX).', 400);
    return;
  }

  const orgId = req.user?.organizationId;
  const userId = req.user?.userId;
  if (!orgId || !userId) {
    sendError(res, 'User organization context missing', 400);
    return;
  }

  try {
    const rawText = await extractTextFromFile(req.file.path);
    const parsed = parseResumeText(rawText);

    const title = req.body.title || `Assessment: ${parsed.candidateInfo.name || parsed.suggestedRole}`;
    const role = req.body.role || parsed.suggestedRole;
    const experienceLevel = req.body.experienceLevel || (parsed.experienceYears > 5 ? 'Senior' : 'Mid-Level');
    const difficulty = req.body.difficulty || 'Intermediate';

    const rounds = getStandardSixRounds(parsed.skills.slice(0, 3).join(', '), role);

    const assessment = await prisma.$transaction(async (tx) => {
      // Create or update Candidate record if email is found
      let candidateId: string | null = null;
      if (parsed.candidateInfo.email) {
        const candidate = await tx.candidate.upsert({
          where: { email: parsed.candidateInfo.email },
          update: {
            resumeUrl: req.file?.path,
            resumeText: parsed.rawText,
            parsedSkills: parsed.skills,
            experienceYears: parsed.experienceYears,
            education: parsed.education,
          },
          create: {
            email: parsed.candidateInfo.email,
            firstName: parsed.candidateInfo.name?.split(' ')[0] || 'Candidate',
            lastName: parsed.candidateInfo.name?.split(' ').slice(1).join(' ') || '',
            phone: parsed.candidateInfo.phone,
            resumeUrl: req.file?.path,
            resumeText: parsed.rawText,
            parsedSkills: parsed.skills,
            experienceYears: parsed.experienceYears,
            education: parsed.education,
          },
        });
        candidateId = candidate.id;
      }

      const created = await tx.assessment.create({
        data: {
          organizationId: orgId,
          createdById: userId,
          title,
          role,
          topic: parsed.skills.slice(0, 4).join(', '),
          jobDescription: req.body.jobDescription || `Resume-based assessment for candidate ${parsed.candidateInfo.name || ''}`,
          requiredSkills: parsed.skills,
          experienceLevel,
          difficulty,
          durationMinutes: 115,
          totalRounds: 6,
          status: AssessmentStatus.DRAFT,
          settings: {
            resumeParsedCandidateId: candidateId,
            candidateName: parsed.candidateInfo.name,
            candidateEmail: parsed.candidateInfo.email,
          },
        },
      });

      for (let i = 0; i < rounds.length; i++) {
        const r = rounds[i];
        const createdRound = await tx.assessmentRound.create({
          data: {
            assessmentId: created.id,
            roundOrder: r.roundOrder,
            roundType: r.roundType,
            title: r.title,
            description: r.description,
            timerMinutes: r.timerMinutes,
            questionCount: r.questionCount,
            passingScore: r.passingScore,
            weight: r.weight,
            isMandatory: r.isMandatory,
            mustPassToContinue: r.mustPassToContinue,
            allowedAnswerModes: r.allowedAnswerModes,
          },
        });

        // Insert suggested resume question
        const suggestedQ = parsed.suggestedQuestions[i];
        if (suggestedQ) {
          await tx.assessmentQuestion.create({
            data: {
              assessmentId: created.id,
              roundId: createdRound.id,
              questionText: suggestedQ.questionText,
              topic: role,
              skill: suggestedQ.skill,
              difficulty: suggestedQ.difficulty,
              questionType: QuestionType.SCENARIO_BASED,
              expectedConcepts: [suggestedQ.skill, 'Practical execution', 'Real-world tradeoffs'],
              semanticFingerprint: `resume-${suggestedQ.skill.toLowerCase().replace(/[^a-z0-9]/g, '-')}-q`,
              allowedModes: r.allowedAnswerModes,
              timeLimitSeconds: Math.floor((r.timerMinutes * 60) / r.questionCount),
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          organizationId: orgId,
          userId,
          action: 'ASSESSMENT_CREATED_RESUME',
          resourceType: 'Assessment',
          resourceId: created.id,
          details: { candidateName: parsed.candidateInfo.name, skillsCount: parsed.skills.length },
        },
      });

      return created;
    });

    const fullAssessment = await prisma.assessment.findUnique({
      where: { id: assessment.id },
      include: {
        rounds: {
          orderBy: { roundOrder: 'asc' },
          include: { questions: true },
        },
      },
    });

    sendSuccess(res, { assessment: fullAssessment, parsedResume: parsed }, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to process resume';
    sendError(res, msg, 422);
  }
}

// 4. List Assessments
export async function listAssessments(req: Request, res: Response): Promise<void> {
  const orgId = req.user?.organizationId;
  if (!orgId) {
    sendError(res, 'Organization context required', 400);
    return;
  }

  const { status, search, page = '1', limit = '10' } = req.query;
  const pageNum = Math.max(1, parseInt(page as string, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
  const skip = (pageNum - 1) * limitNum;

  const whereClause: Record<string, unknown> = {
    organizationId: orgId,
  };

  if (status && Object.values(AssessmentStatus).includes(status as AssessmentStatus)) {
    whereClause.status = status as AssessmentStatus;
  }

  if (search && typeof search === 'string') {
    whereClause.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { role: { contains: search, mode: 'insensitive' } },
      { topic: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [total, assessments] = await Promise.all([
    prisma.assessment.count({ where: whereClause }),
    prisma.assessment.findMany({
      where: whereClause,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        rounds: {
          select: { id: true, roundOrder: true, roundType: true, title: true, timerMinutes: true },
          orderBy: { roundOrder: 'asc' },
        },
        _count: {
          select: {
            invitations: true,
            attempts: true,
          },
        },
      },
    }),
  ]);

  sendSuccess(res, assessments, 200, {
    page: pageNum,
    limit: limitNum,
    total,
    totalPages: Math.ceil(total / limitNum),
  });
}

// 5. Get Assessment Details
export async function getAssessmentById(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const orgId = req.user?.organizationId;

  const assessment = await prisma.assessment.findFirst({
    where: { id, organizationId: orgId || undefined },
    include: {
      createdBy: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
      rounds: {
        orderBy: { roundOrder: 'asc' },
        include: {
          questions: true,
          _count: { select: { sessions: true } },
        },
      },
      invitations: {
        take: 20,
        orderBy: { invitedAt: 'desc' },
        include: {
          candidate: true,
          attempts: { select: { id: true, status: true, totalScore: true, passingStatus: true } },
        },
      },
      _count: {
        select: {
          invitations: true,
          attempts: true,
        },
      },
    },
  });

  if (!assessment) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  sendSuccess(res, assessment);
}

// 6. Update Assessment Metadata
export async function updateAssessment(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const orgId = req.user?.organizationId;

  const existing = await prisma.assessment.findFirst({
    where: { id, organizationId: orgId || undefined },
  });

  if (!existing) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  const { title, role, topic, jobDescription, requiredSkills, experienceLevel, difficulty, durationMinutes } = req.body;

  const updated = await prisma.assessment.update({
    where: { id },
    data: {
      title: title || undefined,
      role: role || undefined,
      topic: topic || undefined,
      jobDescription: jobDescription !== undefined ? jobDescription : undefined,
      requiredSkills: requiredSkills || undefined,
      experienceLevel: experienceLevel || undefined,
      difficulty: difficulty || undefined,
      durationMinutes: durationMinutes ? parseInt(durationMinutes, 10) : undefined,
    },
  });

  sendSuccess(res, updated);
}

// 7. Publish Assessment
export async function publishAssessment(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const orgId = req.user?.organizationId;

  const assessment = await prisma.assessment.findFirst({
    where: { id, organizationId: orgId || undefined },
    include: { rounds: true },
  });

  if (!assessment) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  if (assessment.rounds.length === 0) {
    sendError(res, 'Cannot publish assessment without configured interview rounds.', 422);
    return;
  }

  // Non-negotiable structural rule: Standardized six-round assessment cannot be published with fewer than six rounds
  if (assessment.rounds.length !== 6) {
    sendError(res, 'Cannot publish assessment containing fewer than six standardized rounds.', 422);
    return;
  }

  const totalWeight = assessment.rounds.reduce((acc: number, r: { weight: number }) => acc + r.weight, 0);
  if (Math.abs(totalWeight - 100) > 1.0) {
    sendError(res, `Interview round weights must total 100% before publishing (currently ${totalWeight}%).`, 422);
    return;
  }

  const published = await prisma.assessment.update({
    where: { id },
    data: { status: AssessmentStatus.PUBLISHED },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: orgId!,
      userId: req.user?.userId,
      action: 'ASSESSMENT_PUBLISHED',
      resourceType: 'Assessment',
      resourceId: id,
    },
  });

  sendSuccess(res, published);
}

// 8. Update Assessment Status (PAUSED, ARCHIVED, DRAFT)
export async function updateAssessmentStatus(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const { status } = req.body;
  const orgId = req.user?.organizationId;

  if (!Object.values(AssessmentStatus).includes(status)) {
    sendError(res, `Invalid status. Must be one of: ${Object.values(AssessmentStatus).join(', ')}`, 400);
    return;
  }

  const updated = await prisma.assessment.update({
    where: { id },
    data: { status },
  });

  sendSuccess(res, updated);
}

// 9. Update & Reorder Rounds
export async function updateRounds(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const { rounds } = req.body;

  if (!Array.isArray(rounds) || rounds.length === 0) {
    sendError(res, 'Rounds must be a non-empty array', 400);
    return;
  }

  const existingAssessment = await prisma.assessment.findUnique({
    where: { id },
    include: { rounds: true },
  });

  if (!existingAssessment) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  // Non-negotiable structural rules for standardized six-round recruitment framework
  if (rounds.length !== 6) {
    sendError(res, 'The standardized recruitment framework strictly permits exactly six rounds in predefined sequence.', 422);
    return;
  }

  for (let i = 0; i < 6; i++) {
    if (rounds[i].roundOrder !== undefined && rounds[i].roundOrder !== i + 1) {
      sendError(res, `Cannot change the sequence of the standardized six-round recruitment framework (Round ${i + 1} position invalid).`, 422);
      return;
    }
    if (rounds[i].roundType !== STANDARDIZED_SIX_ROUND_TYPES[i]) {
      sendError(res, `Cannot replace standard round ${i + 1}. Expected ${STANDARDIZED_SIX_ROUND_TYPES[i]}, got ${rounds[i].roundType}.`, 422);
      return;
    }
  }

  const totalWeight = rounds.reduce((acc: number, r: { weight: number }) => acc + (r.weight || 0), 0);
  if (Math.abs(totalWeight - 100) > 1.0) {
    sendError(res, `Total round weights must equal 100% (currently ${totalWeight}%)`, 422);
    return;
  }

  const updatedRounds = await prisma.$transaction(async (tx) => {
    // Delete existing rounds and recreate to maintain order cleanly
    await tx.assessmentRound.deleteMany({
      where: { assessmentId: id },
    });

    const createdList = [];
    for (let i = 0; i < rounds.length; i++) {
      const r = rounds[i];
      const created = await tx.assessmentRound.create({
        data: {
          assessmentId: id,
          roundOrder: i + 1,
          roundType: r.roundType,
          title: r.title,
          description: r.description || null,
          timerMinutes: r.timerMinutes || 15,
          questionCount: r.questionCount || 3,
          passingScore: r.passingScore || 70,
          weight: r.weight || 25,
          isMandatory: r.isMandatory !== undefined ? r.isMandatory : true,
          mustPassToContinue: r.mustPassToContinue || false,
          allowedAnswerModes: r.allowedAnswerModes || [AnswerMode.TEXT, AnswerMode.VOICE],
        },
      });
      createdList.push(created);
    }

    await tx.assessment.update({
      where: { id },
      data: { totalRounds: rounds.length },
    });

    return createdList;
  });

  sendSuccess(res, updatedRounds);
}

// 10. Delete Assessment (Only Draft or Paused)
export async function deleteAssessment(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const orgId = req.user?.organizationId;

  const existing = await prisma.assessment.findFirst({
    where: { id, organizationId: orgId || undefined },
    include: { _count: { select: { attempts: true } } },
  });

  if (!existing) {
    sendError(res, 'Assessment not found', 404);
    return;
  }

  if (existing._count.attempts > 0) {
    sendError(res, 'Cannot delete an assessment that already has candidate interview attempts. Archive it instead.', 400);
    return;
  }

  await prisma.assessment.delete({ where: { id } });
  sendSuccess(res, { deleted: true, id });
}
