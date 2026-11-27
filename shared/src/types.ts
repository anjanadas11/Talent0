import {
  UserRole,
  AssessmentStatus,
  RoundType,
  QuestionType,
  AnswerMode,
  AttemptStatus,
  SessionStatus,
  MessageRole,
  IncidentSeverity,
  IncidentType,
  RecruiterDecision,
} from './enums.js';

export interface UserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  organizationId?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface OrganizationDto {
  id: string;
  name: string;
  slug: string;
  domain?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthResponse {
  user: UserDto;
  organization?: OrganizationDto | null;
  tokens: AuthTokens;
}

export interface CandidateDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  resumeUrl?: string | null;
  parsedSkills?: string[];
  experienceYears?: number | null;
  createdAt: string;
}

export interface AssessmentRoundDto {
  id: string;
  assessmentId: string;
  roundOrder: number;
  roundType: RoundType;
  title: string;
  description?: string | null;
  timerMinutes: number;
  questionCount: number;
  passingScore: number;
  weight: number;
  isMandatory: boolean;
  mustPassToContinue: boolean;
  requiresManualReview?: boolean;
  allowedAnswerModes: AnswerMode[];
}

export interface CandidateRoundStatusDto {
  id: string;
  attemptId: string;
  roundId: string;
  roundOrder: number;
  status: import('./enums.js').RoundState;
  score?: number | null;
  passingScore: number;
  mustPassToContinue: boolean;
  isMandatory: boolean;
  requiresManualReview: boolean;
  originalAiScore?: number | null;
  originalStatus?: import('./enums.js').RoundState | null;
  isOverridden: boolean;
  overrideReason?: string | null;
  overriddenById?: string | null;
  overriddenAt?: string | null;
  startedAt?: string | null;
  submittedAt?: string | null;
  completedAt?: string | null;
  feedback?: string | null;
  evaluationDetails?: any;
  roundTitle?: string;
  roundType?: import('./enums.js').RoundType;
}

export interface AssessmentQuestionDto {
  id: string;
  assessmentId: string;
  roundId: string;
  questionText: string;
  topic: string;
  skill: string;
  subtopic?: string | null;
  difficulty: string;
  questionType: QuestionType;
  expectedConcepts?: string[];
  options?: string[];
  correctAnswers?: string[];
  negativeMarking?: number;
  category?: string;
  timeLimitSeconds?: number;
  allowedModes?: AnswerMode[];
  variantGroupId?: string | null;
}

export interface AssessmentDto {
  id: string;
  organizationId: string;
  createdById: string;
  title: string;
  role: string;
  topic: string;
  jobDescription?: string | null;
  requiredSkills: string[];
  experienceLevel: string;
  difficulty: string;
  durationMinutes: number;
  totalRounds: number;
  status: AssessmentStatus;
  version?: number;
  settings?: any;
  rounds?: AssessmentRoundDto[];
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentInvitationDto {
  id: string;
  assessmentId: string;
  candidateId: string;
  inviteToken: string;
  accessCode: string;
  expiresAt: string;
  maxAttempts: number;
  attemptsUsed: number;
  status: AttemptStatus;
  invitedAt: string;
  candidate?: CandidateDto;
  assessment?: Partial<AssessmentDto>;
}

export interface CandidateAttemptDto {
  id: string;
  invitationId: string;
  candidateId: string;
  assessmentId: string;
  attemptNumber: number;
  status: AttemptStatus;
  currentRoundOrder: number;
  startedAt: string;
  submittedAt?: string | null;
  totalScore?: number | null;
  passingStatus?: boolean | null;
  configVersion?: number;
  configSnapshot?: any;
  roundStatuses?: CandidateRoundStatusDto[];
  proctoringFlagsCount: number;
}

export interface InterviewSessionDto {
  id: string;
  attemptId: string;
  roundId: string;
  currentQuestionIndex: number;
  startedAt: string;
  expiresAt: string;
  completedAt?: string | null;
  status: SessionStatus;
}

export interface InterviewMessageDto {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  audioUrl?: string | null;
  timestamp: string;
}

export interface CandidateAnswerDto {
  id: string;
  sessionId: string;
  questionId: string;
  textAnswer?: string | null;
  codeAnswer?: string | null;
  voiceAudioUrl?: string | null;
  voiceTranscript?: string | null;
  confidenceScore?: number | null;
  submittedAt?: string | null;
}

export interface CompetencyScoreDto {
  id?: string;
  competencyName: string;
  category?: string;
  score: number;
  maxScore?: number;
  performanceLevel?: string;
  evidence: string;
  rationale: string;
  verbatimQuotes?: string[];
  missingConcepts?: string[];
  confidenceLevel?: number;
  limitations?: string | null;
  isSufficientEvidence?: boolean;
  questionId?: string | null;
  answerId?: string | null;
}

export interface EvaluationResultDto {
  id: string;
  attemptId: string;
  roundId: string;
  overallScore: number;
  strengths: string[];
  weaknesses: string[];
  missingConcepts: string[];
  recommendations: string[];
  confidenceLevel: number;
  isReleased: boolean;
  version?: number;
  status?: string;
  limitations?: string | null;
  evaluatedAt: string;
  competencyScores: CompetencyScoreDto[];
}

export interface ProctoringEventDto {
  id: string;
  attemptId: string;
  candidateId: string;
  eventType: IncidentType;
  timestamp: string;
  durationMs: number;
  severity: IncidentSeverity;
  metadata?: Record<string, unknown>;
  evidenceSnapshotUrl?: string | null;
  reviewed?: boolean;
  reviewNotes?: string | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
}

export interface ProctoringSummaryDto {
  attemptId: string;
  totalIncidents: number;
  severityCounts: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
  };
  eventTypeCounts: Record<IncidentType, number>;
  integrityScore: number;
  trustStatus: 'VERIFIED' | 'SUSPICIOUS' | 'FLAGGED_FOR_REVIEW';
  needsReview: boolean;
  firstIncidentAt?: string | null;
  lastIncidentAt?: string | null;
}

export interface ProctoringPolicyDto {
  enabled: boolean;
  enforceFullscreen: boolean;
  gazeThresholdSeconds: number;
  maxLookawayCount: number;
  captureSnapshots: boolean;
  requireWebcam: boolean;
  requireMic: boolean;
}

export interface CandidateConsentDto {
  id: string;
  candidateId: string;
  invitationId: string;
  attemptId?: string | null;
  policyVersion: string;
  categoriesDisclosed: string[];
  status: import('./enums.js').ConsentStatus;
  serverTimestamp: string;
  accommodationNotes?: string | null;
  revokedAt?: string | null;
}

export interface CompetencyEvaluationDto extends CompetencyScoreDto {}

export interface CandidateIntelligenceProfileDto {
  id: string;
  attemptId: string;
  assessmentId: string;
  candidateId: string;
  overallScore: number;
  skillCoverageRatio: number;
  evidenceCoverageRatio: number;
  summary: string;
  keyStrengths: Array<{
    strength: string;
    competency: string;
    quote: string;
    questionId?: string;
    roundOrder?: number;
  }>;
  skillGaps: Array<{
    gap: string;
    competency: string;
    missingConcepts?: string[];
    severity?: string;
  }>;
  recommendations: Array<{
    recommendation: string;
    competency: string;
    practicalExercise?: string;
  }>;
  competencyBreakdown: Record<
    string,
    {
      score: number;
      maxScore: number;
      level: string;
      category: string;
      hasSufficientEvidence: boolean;
      confidence: number;
      evidence: string;
      rounds?: number[];
    }
  >;
  roundScores: Array<{
    roundOrder: number;
    roundTitle: string;
    roundType: string;
    score: number;
    weight: number;
  }>;
  version: number;
  evaluationStatus: string;
  evaluatorNotes?: string | null;
  candidateName?: string;
  candidateEmail?: string;
  role?: string;
  assessmentTitle?: string;
  hrDetails?: {
    expectedSalary?: string | number;
    noticePeriodDays?: number;
    preferredLocation?: string;
    availabilityDate?: string;
    notes?: string;
  } | null;
  latestDecision?: {
    id: string;
    decision: import('./enums.js').RecruiterDecision;
    justification: string;
    recruiterName: string;
    aiRecommendation?: string | null;
    decidedAt: string;
  } | null;
}

export interface RecruiterHiringDecisionDto {
  id: string;
  profileId: string;
  attemptId: string;
  recruiterId: string;
  decision: import('./enums.js').RecruiterDecision;
  justification: string;
  aiRecommendation?: string | null;
  previousDecision?: import('./enums.js').RecruiterDecision | null;
  version: number;
  decidedAt: string;
  recruiterName?: string;
  isLatest?: boolean;
}



export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error: string | null;
  meta?: {
    timestamp: string;
    page?: number;
    limit?: number;
    total?: number;
  };
}

// -------------------------------------------------------------
// STANDARDIZED SIX-ROUND AI RECRUITMENT FRAMEWORK SPECIFICATION
// -------------------------------------------------------------

export interface StandardRoundDefinition {
  roundOrder: number;
  roundType: RoundType;
  title: string;
  description: string;
  purpose: string;
  timerMinutes: number;
  questionCount: number;
  passingScore: number;
  weight: number;
  isMandatory: boolean;
  mustPassToContinue: boolean;
  requiresManualReview: boolean;
  allowedAnswerModes: AnswerMode[];
  supportedQuestionTypes?: QuestionType[];
  evaluationCriteria: string[];
}

export const STANDARDIZED_SIX_ROUNDS: StandardRoundDefinition[] = [
  {
    roundOrder: 1,
    roundType: RoundType.RESUME_SCREENING,
    title: 'Resume Screening',
    description: 'Evaluate educational qualifications, professional experience, and role suitability against the job description.',
    purpose: 'Validate educational background, previous experience, technical skills, certifications, and job description compatibility.',
    timerMinutes: 15,
    questionCount: 3,
    passingScore: 65,
    weight: 15,
    isMandatory: true,
    mustPassToContinue: false,
    requiresManualReview: false,
    allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    supportedQuestionTypes: [QuestionType.THEORETICAL, QuestionType.SCENARIO_BASED],
    evaluationCriteria: [
      'Educational qualifications',
      'Previous work experience',
      'Technical and professional skills',
      'Certifications and achievements',
      'Job description compatibility',
    ],
  },
  {
    roundOrder: 2,
    roundType: RoundType.APTITUDE_ASSESSMENT,
    title: 'Aptitude / Assessment Round',
    description: 'Evaluate reasoning, analytical ability, quantitative aptitude, and general problem-solving skills.',
    purpose: 'Objective evaluation of logical reasoning, numerical calculation, verbal ability, and data interpretation.',
    timerMinutes: 20,
    questionCount: 5,
    passingScore: 70,
    weight: 15,
    isMandatory: true,
    mustPassToContinue: false,
    requiresManualReview: false,
    allowedAnswerModes: [AnswerMode.TEXT],
    supportedQuestionTypes: [
      QuestionType.MULTIPLE_CHOICE,
      QuestionType.MULTIPLE_SELECT,
      QuestionType.TRUE_FALSE,
      QuestionType.NUMERICAL,
      QuestionType.SHORT_ANSWER,
    ],
    evaluationCriteria: [
      'Logical reasoning',
      'Quantitative aptitude',
      'Verbal ability',
      'Analytical reasoning',
      'Data interpretation',
    ],
  },
  {
    roundOrder: 3,
    roundType: RoundType.TECHNICAL_INTERVIEW,
    title: 'Technical Interview',
    description: 'Practical coding, algorithms, engineering concepts, database queries, and system architecture.',
    purpose: 'Evaluate programming languages, frameworks, debugging, data structures, and system design.',
    timerMinutes: 30,
    questionCount: 4,
    passingScore: 70,
    weight: 25,
    isMandatory: true,
    mustPassToContinue: false,
    requiresManualReview: false,
    allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.CODE, AnswerMode.DRAWING],
    supportedQuestionTypes: [
      QuestionType.PRACTICAL_CODING,
      QuestionType.SYSTEM_DESIGN,
      QuestionType.THEORETICAL,
      QuestionType.SCENARIO_BASED,
    ],
    evaluationCriteria: [
      'Programming fundamentals & syntax',
      'Data structures and algorithms',
      'System design & architecture',
      'Debugging & troubleshooting',
      'Domain-specific knowledge',
    ],
  },
  {
    roundOrder: 4,
    roundType: RoundType.BEHAVIORAL_INTERVIEW,
    title: 'AI / HR Behavioral Interview',
    description: 'STAR-based conversational interview evaluating communication, teamwork, and workplace readiness.',
    purpose: 'Evaluate adaptability, decision-making, conflict resolution, situational judgment, and communication.',
    timerMinutes: 20,
    questionCount: 3,
    passingScore: 70,
    weight: 15,
    isMandatory: true,
    mustPassToContinue: false,
    requiresManualReview: false,
    allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    supportedQuestionTypes: [QuestionType.BEHAVIORAL, QuestionType.SCENARIO_BASED],
    evaluationCriteria: [
      'Communication clarity',
      'Teamwork and collaboration',
      'Adaptability and resilience',
      'Conflict resolution',
      'Professional behavior and motivation',
    ],
  },
  {
    roundOrder: 5,
    roundType: RoundType.MANAGERIAL_PRACTICAL,
    title: 'Managerial / Practical Round',
    description: 'Real-world scenarios, leadership, technical decision-making, risk management, and prioritization.',
    purpose: 'Evaluate practical problem solving, resource management, stakeholder alignment, and trade-off analysis.',
    timerMinutes: 25,
    questionCount: 3,
    passingScore: 70,
    weight: 15,
    isMandatory: true,
    mustPassToContinue: false,
    requiresManualReview: false,
    allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE, AnswerMode.DRAWING],
    supportedQuestionTypes: [QuestionType.SCENARIO_BASED, QuestionType.SYSTEM_DESIGN],
    evaluationCriteria: [
      'Real-world situational judgment',
      'Technical leadership and mentorship',
      'Risk management and trade-offs',
      'Prioritization under constraints',
      'Cross-functional problem solving',
    ],
  },
  {
    roundOrder: 6,
    roundType: RoundType.FINAL_HR,
    title: 'Final HR Round',
    description: 'Employment expectations, compensation details, availability, notice period, and recruiter assessment.',
    purpose: 'Capture compensation alignment, notice period, employment preferences, and record final recruiter recommendations.',
    timerMinutes: 15,
    questionCount: 3,
    passingScore: 60,
    weight: 15,
    isMandatory: true,
    mustPassToContinue: false,
    requiresManualReview: false,
    allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    supportedQuestionTypes: [QuestionType.THEORETICAL, QuestionType.SHORT_ANSWER],
    evaluationCriteria: [
      'Salary and compensation expectations',
      'Notice period and availability',
      'Work location preferences',
      'Role and company expectations',
      'Final recruiter recommendation',
    ],
  },
];
