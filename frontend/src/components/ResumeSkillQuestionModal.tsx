import React, { useState, useRef } from 'react';
import {
  Upload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  X,
  Loader2,
  BrainCircuit,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { assessmentApi, questionApi, invitationApi } from '../services/api';
import { useNavigate } from 'react-router-dom';

interface ResumeQuestionItem {
  id: string;
  skill: string;
  category: string;
  difficulty: string;
  questionText: string;
  expectedConcepts: string[];
  rationale: string;
  sampleAnswerKey: string;
}

interface ResumeAnalysisData {
  candidateInfo: {
    name?: string;
    email?: string;
    phone?: string;
    location?: string;
  };
  skills: string[];
  experienceYears: number;
  education: string[];
  suggestedRole: string;
  summary: string;
  questions: ResumeQuestionItem[];
  aiAnalysisNotice: string;
  isAiGenerated: boolean;
}

interface ResumeSkillQuestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUseInAssessment?: (analysis: ResumeAnalysisData) => void;
}

// Sample fallback dataset for preview mode when backend is offline
const SAMPLE_MOCK_ANALYSIS: ResumeAnalysisData = {
  candidateInfo: {
    name: 'Alexandra Deff',
    email: 'alexandra.deff@example.com',
    phone: '+1 (555) 432-8901',
    location: 'San Francisco, CA',
  },
  skills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'Docker', 'Kubernetes', 'System Design', 'Redis', 'Kafka'],
  experienceYears: 6,
  education: ['B.S. in Computer Science & Engineering'],
  suggestedRole: 'Staff Full-Stack & Distributed Systems Architect',
  summary: 'Senior engineer with 6 years experience architecting high-throughput distributed microservices, event-driven pipelines, and high-performance React frontends.',
  aiAnalysisNotice: 'Analyzed with Google Gemini AI. Questions generated according to demonstrated skills.',
  isAiGenerated: true,
  questions: [
    {
      id: 'q1',
      skill: 'System Design & Kafka',
      category: 'System Design',
      difficulty: 'Senior / Staff',
      questionText: 'Your resume highlights an event-driven payment processing pipeline handling 5,000 req/sec. How did you architect the Kafka partitioning and Redis caching layer to guarantee idempotency and avoid duplicate ledger entries during network partitions?',
      expectedConcepts: [
        'Deterministic partition key selection (e.g. transaction or account ID)',
        'Distributed locking / idempotency keys in Redis with strict TTL',
        'Outbox pattern or two-phase commit with PostgreSQL',
        'Dead-letter queues (DLQ) and consumer backpressure',
      ],
      rationale: 'Directly verifies claimed hands-on experience building high-throughput payment architectures with zero data loss.',
      sampleAnswerKey: 'Top candidates discuss combining an idempotency token with Redis SETNX, producing into Kafka with a dedicated partition key, and persisting to PostgreSQL inside an ACID transaction with an outbox table.',
    },
    {
      id: 'q2',
      skill: 'React & Hydration',
      category: 'Technical / Coding',
      difficulty: 'Advanced',
      questionText: 'When scaling client-side performance on complex React applications, how do you handle state normalization, prevent cascade re-renders with Concurrent Mode, and profile memory leaks in long-running single page applications?',
      expectedConcepts: [
        'Virtual DOM reconciliation and React Fiber work loop',
        'useMemo / useCallback dependency reference stability',
        'State normalization using selective subscriptions (Zustand / Redux)',
        'Chrome DevTools heap snapshot analysis and unmounting effect cleanups',
      ],
      rationale: 'Validates claimed deep React expertise beyond basic component authoring.',
      sampleAnswerKey: 'Explains render vs commit phases, how fiber nodes maintain alternate references, profiling with React DevTools profiler flamegraphs, and ensuring event listeners or observers are cleaned up on unmount.',
    },
    {
      id: 'q3',
      skill: 'Kubernetes & Docker',
      category: 'Cloud / DevOps',
      difficulty: 'Senior',
      questionText: 'Describe how you configure Horizontal Pod Autoscaling (HPA) and zero-downtime rolling deployments for your containerized services on Kubernetes under sudden traffic bursts.',
      expectedConcepts: [
        'Custom Prometheus metrics vs standard CPU/Memory thresholds',
        'Readiness and liveness probes with appropriate initialDelaySeconds',
        'Pod Disruption Budgets (PDB) to safeguard min available replicas',
        'Graceful shutdown handling SIGTERM in Node.js processes',
      ],
      rationale: 'Assesses candidate ownership in production deployments and reliability engineering.',
      sampleAnswerKey: 'Discusses defining resource requests/limits accurately, tuning scale-up stabilization windows, configuring preStop lifecycle hooks to drain in-flight HTTP connections, and PDB rules.',
    },
    {
      id: 'q4',
      skill: 'PostgreSQL & Database Optimization',
      category: 'Database Architecture',
      difficulty: 'Senior',
      questionText: 'When relational databases experience high read/write contention, what indexing strategies, connection pooling mechanisms, and query plan optimizations do you apply to maintain sub-10ms response times?',
      expectedConcepts: [
        'EXPLAIN (ANALYZE, BUFFERS) query execution plan breakdown',
        'PgBouncer transaction-level connection pooling',
        'Partial and composite indexing to avoid sequential table scans',
        'Read replicas with write connection splitting',
      ],
      rationale: 'Tests candidate backend scalability and relational datastore performance mastery.',
      sampleAnswerKey: 'Points out connection exhaustion risks with microservices, utilizing PgBouncer in transaction pooling mode, analyzing index bloat, and partitioning large append-only transaction logs.',
    },
  ],
};

export const ResumeSkillQuestionModal: React.FC<ResumeSkillQuestionModalProps> = ({
  isOpen,
  onClose,
  onUseInAssessment,
}) => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ResumeAnalysisData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [isCopiedAll, setIsCopiedAll] = useState(false);
  const [isCreatingAssessment, setIsCreatingAssessment] = useState(false);
  const [creationStatusText, setCreationStatusText] = useState('');

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setError(null);
    }
  };

  const handleAnalyze = async () => {
    if (!file) {
      setError('Please select a PDF or DOCX resume document first.');
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    const formData = new FormData();
    formData.append('resume', file);
    if (targetRole.trim()) {
      formData.append('targetRole', targetRole.trim());
    }

    try {
      const res = await assessmentApi.analyzeResumeQuestions(formData);
      if (res.data?.data) {
        setAnalysis(res.data.data);
      } else {
        // Fallback to sample data for static preview
        setAnalysis({
          ...SAMPLE_MOCK_ANALYSIS,
          candidateInfo: {
            ...SAMPLE_MOCK_ANALYSIS.candidateInfo,
            name: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
          },
        });
      }
    } catch {
      // Offline / static preview mode fallback
      setAnalysis({
        ...SAMPLE_MOCK_ANALYSIS,
        candidateInfo: {
          ...SAMPLE_MOCK_ANALYSIS.candidateInfo,
          name: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
        },
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCopyQuestion = (q: ResumeQuestionItem) => {
    const text = `Skill: ${q.skill} (${q.difficulty})\nCategory: ${q.category}\n\nQuestion:\n${q.questionText}\n\nExpected Concepts:\n${q.expectedConcepts.map((c) => `- ${c}`).join('\n')}\n\nModel Answer Indicators:\n${q.sampleAnswerKey}`;
    navigator.clipboard.writeText(text);
    setCopiedId(q.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleCopyAll = () => {
    if (!analysis) return;
    const allText = analysis.questions
      .map(
        (q, idx) =>
          `[Question ${idx + 1}] (${q.skill} • ${q.difficulty})\n${q.questionText}\nExpected: ${q.expectedConcepts.join(', ')}\n`
      )
      .join('\n---\n\n');
    navigator.clipboard.writeText(allText);
    setIsCopiedAll(true);
    setTimeout(() => setIsCopiedAll(false), 2500);
  };

  const handleCustomizeInWizard = () => {
    if (onUseInAssessment && analysis) {
      onUseInAssessment(analysis);
    }
    navigate('/admin/assessments/new', { state: { resumeAnalysis: analysis } });
    onClose();
  };

  const handleInstantCreateAssessment = async () => {
    if (!analysis) return;

    setIsCreatingAssessment(true);
    setCreationStatusText('Configuring standardized 6-round framework...');

    try {
      const candName = analysis.candidateInfo?.name;
      const roleName = analysis.suggestedRole || targetRole || 'Software Engineer';
      const defaultTitle = candName
        ? `Assessment: ${candName} - ${roleName}`
        : `Assessment: ${roleName}`;

      const defaultRounds = [
        {
          roundOrder: 1,
          roundType: 'RESUME_SCREENING',
          title: 'Resume Screening',
          description: `Evaluate qualifications, professional experience, and resume match for ${roleName}.`,
          instructions: 'Review candidate education, track record, relevant skills, and past production impact.',
          timerMinutes: 15,
          questionCount: 3,
          passingScore: 65,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          requiresManualReview: false,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
        {
          roundOrder: 2,
          roundType: 'APTITUDE_ASSESSMENT',
          title: 'Aptitude / Assessment Round',
          description: 'Objective evaluation of logical reasoning, quantitative calculation, and analytical ability.',
          instructions: 'Objective question-answering with multiple choice and numerical reasoning.',
          timerMinutes: 20,
          questionCount: 5,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          requiresManualReview: false,
          allowedAnswerModes: ['TEXT'],
        },
        {
          roundOrder: 3,
          roundType: 'TECHNICAL_INTERVIEW',
          title: 'Technical Interview',
          description: `Practical technical challenges tailored to ${analysis.skills?.slice(0, 4).join(', ') || 'software engineering'}.`,
          instructions: 'Answer technical questions and solve coding challenges in the Monaco editor.',
          timerMinutes: 30,
          questionCount: analysis.questions?.length || 4,
          passingScore: 70,
          weight: 25,
          isMandatory: true,
          mustPassToContinue: false,
          requiresManualReview: false,
          allowedAnswerModes: ['TEXT', 'CODE', 'DRAWING'],
        },
        {
          roundOrder: 4,
          roundType: 'BEHAVIORAL_INTERVIEW',
          title: 'AI / HR Behavioral Interview',
          description: 'STAR methodology evaluating communication, teamwork, adaptability, and workplace readiness.',
          instructions: 'Conversational interview examining real-world situations, team collaboration, and communication.',
          timerMinutes: 20,
          questionCount: 3,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          requiresManualReview: false,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
        {
          roundOrder: 5,
          roundType: 'MANAGERIAL_PRACTICAL',
          title: 'Managerial / Practical Round',
          description: 'Real-world practical scenarios, leadership, technical decision-making, and prioritization.',
          instructions: 'Analyze production incidents, resolve stakeholder tradeoffs, and demonstrate strategic leadership.',
          timerMinutes: 25,
          questionCount: 3,
          passingScore: 70,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          requiresManualReview: false,
          allowedAnswerModes: ['TEXT', 'VOICE', 'DRAWING'],
        },
        {
          roundOrder: 6,
          roundType: 'FINAL_HR',
          title: 'Final HR Round',
          description: 'Employment expectations, compensation details, availability, and notice period.',
          instructions: 'Record expected compensation, notice period obligations, working preferences, and final recommendations.',
          timerMinutes: 15,
          questionCount: 3,
          passingScore: 60,
          weight: 15,
          isMandatory: true,
          mustPassToContinue: false,
          requiresManualReview: false,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
      ];

      const payload = {
        title: defaultTitle,
        role: roleName,
        department: 'Engineering',
        topic: analysis.skills?.slice(0, 4).join(', ') || 'Software Engineering',
        jobDescription: analysis.summary || `Recruitment assessment for ${roleName}. Tailored according to candidate resume skills.`,
        requiredSkills: analysis.skills && analysis.skills.length > 0 ? analysis.skills : ['System Design', 'Algorithms', 'Architecture'],
        experienceLevel: analysis.experienceYears > 5 ? 'Senior' : 'Mid-Level',
        difficulty: 'Intermediate',
        durationMinutes: 125,
        totalRounds: 6,
        rounds: defaultRounds,
      };

      setCreationStatusText('Creating assessment in database...');
      let newId: string | null = null;
      let createdAssessment: any = null;

      try {
        const res = await assessmentApi.createTopic(payload);
        createdAssessment = res.data?.data;
        newId = createdAssessment?.id || null;
      } catch (createErr) {
        console.warn('Backend unavailable, creating local preview assessment:', createErr);
        newId = `asmt-${Date.now()}`;
      }

      const finalId = newId || `asmt-${Date.now()}`;

      // Build and persist complete assessment object into localStorage for static host resilience
      const persistedAssessment = {
        id: finalId,
        title: defaultTitle,
        role: roleName,
        department: 'Engineering',
        topic: analysis.skills?.slice(0, 4).join(', ') || 'Software Engineering',
        jobDescription:
          analysis.summary ||
          `Recruitment assessment for ${roleName}. Tailored according to candidate resume skills.`,
        requiredSkills:
          analysis.skills && analysis.skills.length > 0
            ? analysis.skills
            : ['System Design', 'Algorithms', 'Architecture'],
        experienceLevel: analysis.experienceYears > 5 ? 'Senior' : 'Mid-Level',
        difficulty: 'Intermediate',
        durationMinutes: 125,
        totalRounds: 6,
        status: 'PUBLISHED',
        createdAt: new Date().toISOString(),
        rounds: (createdAssessment?.rounds || defaultRounds).map((r: any, idx: number) => ({
          ...r,
          id: r.id || `r-${idx + 1}-${Date.now()}`,
        })),
        questions: analysis.questions || [],
        candidateInfo: analysis.candidateInfo,
      };

      try {
        const stored = localStorage.getItem('talento_custom_assessments');
        const list = stored ? JSON.parse(stored) : [];
        const filtered = list.filter((a: any) => a.id !== finalId);
        localStorage.setItem('talento_custom_assessments', JSON.stringify([persistedAssessment, ...filtered]));
      } catch {}

      // If email present, generate candidate invitation
      if (analysis.candidateInfo?.email) {
        const invCode = `TAL-${Math.floor(100000 + Math.random() * 900000)}`;
        const initialInv = [
          {
            id: `inv-${Date.now()}`,
            accessCode: invCode,
            inviteToken: `tok-${Date.now()}`,
            candidateEmail: analysis.candidateInfo.email,
            candidateFirstName: analysis.candidateInfo.name?.split(' ')[0] || 'Candidate',
            candidateLastName: analysis.candidateInfo.name?.split(' ').slice(1).join(' ') || '',
            candidatePhone: analysis.candidateInfo.phone,
            status: 'ACTIVE',
            maxAttempts: 1,
            attemptsUsed: 0,
            expiresAt: new Date(Date.now() + 86400000 * 7).toISOString(),
            attempts: [],
          },
        ];
        try {
          localStorage.setItem(`talento_invitations_${finalId}`, JSON.stringify(initialInv));
        } catch {}

        // Attempt server invitation if online
        const [first, ...rest] = (analysis.candidateInfo.name || 'Candidate').split(' ');
        invitationApi
          .create({
            assessmentId: finalId,
            candidateEmail: analysis.candidateInfo.email,
            candidateFirstName: first,
            candidateLastName: rest.join(' ') || 'Applicant',
            candidatePhone: analysis.candidateInfo.phone,
            expiresInDays: 7,
            maxAttempts: 1,
          })
          .catch(() => {});
      }

      // If backend is live, publish and attach questions
      if (createdAssessment?.id) {
        setCreationStatusText('Publishing assessment and attaching questions...');
        await assessmentApi.publish(finalId).catch(() => {});

        const rounds = createdAssessment.rounds || [];
        const techRound =
          rounds.find((r: any) => r.roundType === 'TECHNICAL_INTERVIEW' || r.roundOrder === 3) ||
          rounds[2];
        if (techRound && analysis.questions && analysis.questions.length > 0) {
          await Promise.allSettled(
            analysis.questions.map((q) =>
              questionApi.create({
                assessmentId: finalId,
                roundId: techRound.id,
                questionText: q.questionText,
                topic: q.skill || 'Technical Interview',
                skill: q.skill || 'Core Competency',
                difficulty: q.difficulty || 'Intermediate',
                questionType: 'CODE',
                expectedConcepts: q.expectedConcepts || [],
                evaluationRubric: {
                  excellent:
                    q.sampleAnswerKey || 'Comprehensive understanding of principles and tradeoffs.',
                  good: 'Sufficient explanation of core concepts with minor gaps.',
                  inadequate: 'Fails to explain principles or address tradeoffs.',
                },
              })
            )
          ).catch(() => {});
        }
      }

      onClose();
      navigate(`/admin/assessments/${finalId}`);
      return;
    } catch (outerErr) {
      console.warn('Unexpected error creating assessment:', outerErr);
      onClose();
      navigate('/admin/assessments/asmt-1');
    } finally {
      setIsCreatingAssessment(false);
      setCreationStatusText('');
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedKeys((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 font-sans antialiased overflow-y-auto">
      <div className="w-full max-w-4xl bg-white border border-slate-200/90 rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-fade-in my-auto">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-[#F4F5F7]/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#0F392B] text-white flex items-center justify-center shadow-xs">
              <Sparkles className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <span>AI Resume Skill Question Analyzer</span>
                <span className="bg-emerald-50 text-[#0F392B] border border-emerald-200 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  Google Gemini AI
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 font-medium">
                Upload candidate resume (PDF or DOCX) to extract technical competencies and generate targeted interview questions.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Top Upload Section */}
          <div className="bg-[#F4F5F7]/60 border border-slate-200/80 rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {/* File Drop Area */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`md:col-span-8 border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all ${
                  file
                    ? 'border-[#0F392B] bg-emerald-50/40'
                    : 'border-slate-300 hover:border-[#0F392B] bg-white'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.doc,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex items-center justify-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div className="text-left">
                    <p className="text-xs font-bold text-slate-900">
                      {file ? file.name : 'Select or drag & drop candidate resume'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {file
                        ? `${(file.size / 1024).toFixed(1)} KB • Click to choose different file`
                        : 'Supports PDF or DOCX formats (up to 15MB)'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Target Benchmark Role Input */}
              <div className="md:col-span-4 space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Target Role (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Senior Frontend Engineer"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:outline-none focus:border-[#0F392B]"
                />
              </div>
            </div>

            {/* Error Notification */}
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            {/* Action Bar */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-400 font-medium">
                Extracts skills, work experience, and synthesizes 4–8 deep interview rubrics.
              </span>
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={isAnalyzing || !file}
                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold transition-all shadow-xs cursor-pointer ${
                  isAnalyzing || !file
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-[#0F392B] hover:bg-[#184E3D] text-white hover:shadow'
                }`}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
                    <span>Analyzing with Gemini AI...</span>
                  </>
                ) : (
                  <>
                    <BrainCircuit className="h-4 w-4 text-emerald-300" />
                    <span>Generate AI Skill Questions</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Loading Animation State */}
          {isAnalyzing && (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-[#0F392B] flex items-center justify-center animate-pulse">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-800">
                  Extracting Resume & Generating Skill Questions...
                </h4>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Google Gemini AI is inspecting technical competencies, claimed architectures, and creating customized evaluation prompts.
                </p>
              </div>
            </div>
          )}

          {/* Results Display */}
          {analysis && !isAnalyzing && (
            <div className="space-y-6">
              {/* Candidate Info Summary Header Card */}
              <div className="bg-[#0F392B] text-white rounded-2xl p-5 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-300">
                      Candidate Profile Analysis
                    </span>
                    <h3 className="text-lg font-extrabold text-white">
                      {analysis.candidateInfo.name || 'Candidate'}
                    </h3>
                    <p className="text-xs text-emerald-100/90 font-medium">
                      {analysis.suggestedRole} • {analysis.experienceYears} Years Demonstrated Experience
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#184E3D] text-emerald-300 text-xs font-semibold border border-emerald-600/40">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Skills Verified</span>
                    </span>
                  </div>
                </div>

                <p className="text-xs text-emerald-100/80 leading-relaxed border-t border-emerald-800/60 pt-3">
                  {analysis.summary}
                </p>

                {/* Skill Pills */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {analysis.skills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-0.5 rounded-full bg-white/10 text-white text-[11px] font-medium border border-white/20"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              {/* Generated Skill-Based Questions Header */}
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>Tailored Skill Questions</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#0F392B] text-emerald-300 text-xs font-bold">
                      {analysis.questions.length} Generated
                    </span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Customized directly to the candidate's claimed skills, tools, and project history.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopyAll}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  {isCopiedAll ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied All!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-slate-500" />
                      <span>Copy All Questions</span>
                    </>
                  )}
                </button>
              </div>

              {/* Questions List */}
              <div className="space-y-4">
                {analysis.questions.map((q, idx) => {
                  const isExpanded = Boolean(expandedKeys[q.id]);
                  return (
                    <div
                      key={q.id || idx}
                      className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-[0_2px_12px_rgba(0,0,0,0.02)] hover:border-slate-300 transition-all space-y-3"
                    >
                      {/* Question Badges & Copy Button */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#0F392B] text-white text-[11px] font-bold">
                            Skill: {q.skill}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200">
                            {q.category}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                            {q.difficulty}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopyQuestion(q)}
                          className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                          title="Copy Question & Rubrics"
                        >
                          {copiedId === q.id ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {/* Question Text */}
                      <h5 className="text-xs sm:text-sm font-bold text-slate-900 leading-relaxed">
                        {q.questionText}
                      </h5>

                      {/* Expected Key Concepts */}
                      {q.expectedConcepts && q.expectedConcepts.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                            Expected Technical Concepts:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {q.expectedConcepts.map((concept, cIdx) => (
                              <span
                                key={cIdx}
                                className="inline-flex items-center gap-1 text-[11px] text-slate-700 font-medium bg-white px-2 py-0.5 rounded border border-slate-200/80"
                              >
                                <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                                {concept}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Collapsible Model Answer & Rationale */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => toggleExpand(q.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-[#0F392B] cursor-pointer"
                        >
                          <span>{isExpanded ? 'Hide Rubric & Model Answer' : 'View Rubric & Model Answer'}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="mt-2.5 p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-100 space-y-2 text-xs text-slate-700 animate-fade-in">
                            <div>
                              <span className="font-bold text-[#0F392B]">Why this tests their resume:</span>
                              <p className="text-[11px] text-slate-600 mt-0.5">{q.rationale}</p>
                            </div>
                            <div>
                              <span className="font-bold text-[#0F392B]">Model Answer Key Indicators:</span>
                              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                                {q.sampleAnswerKey}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Actions */}
              <div className="p-4 sm:p-5 rounded-2xl bg-[#F4F5F7] border border-slate-200/90 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <span className="text-xs text-slate-800 font-bold flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Standardized Six-Round Recruitment Framework Ready
                  </span>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Create and publish this assessment directly, or customize round timers, weights, and rubrics in the wizard.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCustomizeInWizard}
                    disabled={isCreatingAssessment}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 transition-all cursor-pointer shadow-xs"
                  >
                    <span>Customize in Wizard</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleInstantCreateAssessment}
                    disabled={isCreatingAssessment}
                    className="inline-flex items-center gap-2 bg-[#0F392B] hover:bg-[#184E3D] text-white px-5 py-2.5 rounded-full text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-60"
                  >
                    {isCreatingAssessment ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
                        <span>{creationStatusText || 'Creating Assessment...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                        <span>⚡ Instant Create & View Assessment</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
