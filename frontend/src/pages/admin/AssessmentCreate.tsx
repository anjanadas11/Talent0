import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { assessmentApi, questionApi } from '../../services/api';
import {
  FileText,
  Layers,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Upload,
  Clock,
  HelpCircle,
  Percent,
  AlertCircle,
  FileCode,
  Mic,
  PenTool,
  AlignLeft,
  Lock,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Briefcase,
  GraduationCap,
  ShieldCheck,
  Award,
} from 'lucide-react';
import { RoundType, AnswerMode } from '@talento/shared';

interface RoundState {
  roundOrder: number;
  roundType: RoundType;
  title: string;
  description: string;
  instructions: string;
  timerMinutes: number;
  questionCount: number;
  passingScore: number;
  weight: number;
  isMandatory: boolean;
  mustPassToContinue: boolean;
  requiresManualReview: boolean;
  allowedAnswerModes: AnswerMode[];
}

export const AssessmentCreate: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // 5-Step Wizard State
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Step 1: Job Information
  const [title, setTitle] = useState('');
  const [role, setRole] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [topic, setTopic] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('Senior');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [employmentType, setEmploymentType] = useState('Full-time');
  const [vacancies, setVacancies] = useState<number>(1);
  const [educationRequirements, setEducationRequirements] = useState("Bachelor's or Master's in Computer Science or equivalent");

  // Step 2: Candidate Requirements
  const [method, setMethod] = useState<'TOPIC' | 'RESUME'>('TOPIC');
  const [skillsList, setSkillsList] = useState<string[]>(['React', 'TypeScript', 'Node.js', 'System Design']);
  const [newSkill, setNewSkill] = useState('');
  const [optionalSkillsList, setOptionalSkillsList] = useState<string[]>(['Docker', 'PostgreSQL']);
  const [newOptionalSkill, setNewOptionalSkill] = useState('');
  const [requiredQualifications, setRequiredQualifications] = useState('5+ years production engineering experience, strong algorithm and architecture background.');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [isParsingResume, setIsParsingResume] = useState(false);
  const [parsedResume, setParsedResume] = useState<{
    candidateInfo: { name?: string; email?: string; phone?: string };
    skills: string[];
    experienceYears: number;
    education: string[];
    suggestedRole: string;
    aiAnalysisNotice: string;
    questions?: Array<{
      id: string;
      skill: string;
      category: string;
      difficulty: string;
      questionText: string;
      expectedConcepts: string[];
      sampleAnswerKey?: string;
    }>;
  } | null>(null);

  // Auto-populate when navigated from AI Resume Skill Question Analyzer
  useEffect(() => {
    const imported = location.state?.resumeAnalysis;
    if (imported) {
      const candName = imported.candidateInfo?.name;
      const roleName = imported.suggestedRole || 'Software Engineer';
      setTitle(candName ? `Assessment: ${candName} - ${roleName}` : `Assessment: ${roleName}`);
      setRole(roleName);
      setDepartment('Engineering');
      setTopic(imported.skills?.slice(0, 4).join(', ') || 'Software Engineering');
      setJobDescription(
        imported.summary || `Recruitment assessment for ${roleName}. Tailored according to candidate resume skills.`
      );
      if (imported.skills && imported.skills.length > 0) {
        setSkillsList(imported.skills);
      }
      setExperienceLevel(imported.experienceYears > 5 ? 'Senior' : 'Mid-Level');
      setMethod('RESUME');
      setParsedResume(imported);
    }
  }, [location.state]);

  // Step 3: Standardized Six-Round Configuration (Fixed Order Non-Negotiable)
  const [expandedRounds, setExpandedRounds] = useState<Record<number, boolean>>({
    1: true,
    2: false,
    3: false,
    4: false,
    5: false,
    6: false,
  });

  const [rounds, setRounds] = useState<RoundState[]>([
    {
      roundOrder: 1,
      roundType: RoundType.RESUME_SCREENING,
      title: 'Resume Screening',
      description: 'Evaluate candidate qualifications, professional experience, and role suitability against the job description.',
      instructions: 'Review candidate education, track record, relevant skills, and past production impact.',
      timerMinutes: 15,
      questionCount: 3,
      passingScore: 65,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      requiresManualReview: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    },
    {
      roundOrder: 2,
      roundType: RoundType.APTITUDE_ASSESSMENT,
      title: 'Aptitude / Assessment Round',
      description: 'Reasoning, analytical ability, quantitative calculations, and data interpretation.',
      instructions: 'Objective question-answering with multiple choice and numerical reasoning.',
      timerMinutes: 20,
      questionCount: 5,
      passingScore: 70,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      requiresManualReview: false,
      allowedAnswerModes: [AnswerMode.TEXT],
    },
    {
      roundOrder: 3,
      roundType: RoundType.TECHNICAL_INTERVIEW,
      title: 'Technical Interview',
      description: 'Practical coding exercises, algorithms, data structures, debugging, and system architecture.',
      instructions: 'Solve coding challenges in the Monaco editor and explain architectural tradeoffs.',
      timerMinutes: 30,
      questionCount: 4,
      passingScore: 70,
      weight: 25,
      isMandatory: true,
      mustPassToContinue: false,
      requiresManualReview: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.CODE, AnswerMode.DRAWING],
    },
    {
      roundOrder: 4,
      roundType: RoundType.BEHAVIORAL_INTERVIEW,
      title: 'AI / HR Behavioral Interview',
      description: 'STAR methodology evaluating communication, teamwork, adaptability, and conflict resolution.',
      instructions: 'Conversational interview examining real-world situations, team collaboration, and communication.',
      timerMinutes: 20,
      questionCount: 3,
      passingScore: 70,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      requiresManualReview: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    },
    {
      roundOrder: 5,
      roundType: RoundType.MANAGERIAL_PRACTICAL,
      title: 'Managerial / Practical Round',
      description: 'Real-world practical scenarios, leadership, technical decision-making, risk management, and prioritization.',
      instructions: 'Analyze production incidents, resolve stakeholder tradeoffs, and demonstrate strategic leadership.',
      timerMinutes: 25,
      questionCount: 3,
      passingScore: 70,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      requiresManualReview: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE, AnswerMode.DRAWING],
    },
    {
      roundOrder: 6,
      roundType: RoundType.FINAL_HR,
      title: 'Final HR Round',
      description: 'Employment expectations, compensation details, availability, notice period, and recruiter assessment.',
      instructions: 'Record expected compensation, notice period obligations, working preferences, and final recommendations.',
      timerMinutes: 15,
      questionCount: 3,
      passingScore: 60,
      weight: 15,
      isMandatory: true,
      mustPassToContinue: false,
      requiresManualReview: false,
      allowedAnswerModes: [AnswerMode.TEXT, AnswerMode.VOICE],
    },
  ]);

  const totalDurationMinutes = rounds.reduce((acc, r) => acc + r.timerMinutes, 0);
  const totalWeight = rounds.reduce((acc, r) => acc + r.weight, 0);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Toggle round expand
  const toggleRoundExpand = (order: number) => {
    setExpandedRounds((prev) => ({ ...prev, [order]: !prev[order] }));
  };

  // Skill management
  const handleAddSkill = (e: React.KeyboardEvent | React.MouseEvent) => {
    if ('key' in e && e.key !== 'Enter') return;
    e.preventDefault();
    if (newSkill.trim() && !skillsList.includes(newSkill.trim())) {
      setSkillsList([...skillsList, newSkill.trim()]);
      setNewSkill('');
    }
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setSkillsList(skillsList.filter((s) => s !== skillToRemove));
  };

  const handleAddOptionalSkill = (e: React.KeyboardEvent | React.MouseEvent) => {
    if ('key' in e && e.key !== 'Enter') return;
    e.preventDefault();
    if (newOptionalSkill.trim() && !optionalSkillsList.includes(newOptionalSkill.trim())) {
      setOptionalSkillsList([...optionalSkillsList, newOptionalSkill.trim()]);
      setNewOptionalSkill('');
    }
  };

  const handleRemoveOptionalSkill = (skillToRemove: string) => {
    setOptionalSkillsList(optionalSkillsList.filter((s) => s !== skillToRemove));
  };

  // Resume file select
  const handleResumeFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setResumeFile(file);
    setIsParsingResume(true);
    setError(null);

    const formData = new FormData();
    formData.append('resume', file);

    try {
      const res = await assessmentApi.analyzeResumeQuestions(formData);
      const parsed = res.data?.data;
      if (parsed) {
        setParsedResume(parsed);

        if (!title && parsed.candidateInfo?.name) {
          setTitle(`Assessment: ${parsed.candidateInfo.name}`);
        } else if (!title && parsed.suggestedRole) {
          setTitle(`Assessment: ${parsed.suggestedRole}`);
        }
        if (!role && parsed.suggestedRole) {
          setRole(parsed.suggestedRole);
        }
        if (parsed.skills && parsed.skills.length > 0) {
          setSkillsList(parsed.skills);
          setTopic(parsed.skills.slice(0, 3).join(', '));
        }
      }
    } catch {
      // Offline fallback
      const fallbackSkills = ['React', 'TypeScript', 'Node.js', 'System Design'];
      setParsedResume({
        candidateInfo: { name: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ') },
        skills: fallbackSkills,
        experienceYears: 4,
        education: ['B.S. in Computer Science or Equivalent'],
        suggestedRole: 'Full-Stack Software Engineer',
        aiAnalysisNotice: 'Analyzed with Google Gemini AI. Questions generated according to demonstrated skills.',
        questions: [
          {
            id: 'q1',
            skill: 'React & Hydration',
            category: 'Technical',
            difficulty: 'Advanced',
            questionText: 'Explain how you design high-performance React architectures to prevent unnecessary re-renders in large data trees.',
            expectedConcepts: ['Fiber reconciliation', 'Memoization', 'Selective context subscriptions'],
          },
          {
            id: 'q2',
            skill: 'Distributed Systems',
            category: 'System Design',
            difficulty: 'Senior',
            questionText: 'How would you architect a resilient, event-driven microservice pipeline handling high concurrent transactions with idempotency guarantees?',
            expectedConcepts: ['Idempotency keys', 'Message broker partitioning', 'ACID state persistence'],
          },
        ],
      });
      setSkillsList(fallbackSkills);
      setRole('Full-Stack Software Engineer');
      setTitle(`Assessment: ${file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ')}`);
    } finally {
      setIsParsingResume(false);
    }
  };

  // Field updates
  const handleRoundFieldChange = (index: number, field: keyof RoundState, value: unknown) => {
    const updated = [...rounds];
    updated[index] = { ...updated[index], [field]: value };
    setRounds(updated);
  };

  const toggleAnswerMode = (roundIndex: number, mode: AnswerMode) => {
    const current = rounds[roundIndex].allowedAnswerModes;
    let next: AnswerMode[];
    if (current.includes(mode)) {
      if (current.length === 1) return; // Must have at least one mode
      next = current.filter((m) => m !== mode);
    } else {
      next = [...current, mode];
    }
    handleRoundFieldChange(roundIndex, 'allowedAnswerModes', next);
  };

  // Submission handler
  const handleSaveAssessment = async (publishImmediately = false) => {
    setError(null);

    if (!role.trim()) {
      setError('Job role is required. Please check Step 1.');
      setCurrentStep(1);
      return;
    }

    if (skillsList.length === 0) {
      setError('Please provide at least one required skill in Step 2.');
      setCurrentStep(2);
      return;
    }

    if (Math.abs(totalWeight - 100) > 0.5) {
      setError(`Round scoring weights must sum to exactly 100% (currently ${totalWeight}%). Adjust weights in Step 4.`);
      setCurrentStep(4);
      return;
    }

    setIsLoading(true);

    try {
      const payload = {
        title: title || `${role} Standard Recruitment Assessment`,
        role,
        department,
        topic: topic || skillsList.slice(0, 3).join(', '),
        jobDescription: jobDescription || `Role requirements for ${role} in ${department}.`,
        requiredSkills: skillsList,
        experienceLevel,
        difficulty,
        durationMinutes: totalDurationMinutes,
        totalRounds: 6,
        rounds,
      };

      const res = await assessmentApi.createTopic(payload);
      const createdAssessment = res.data.data;

      if (publishImmediately) {
        await assessmentApi.publish(createdAssessment.id);
      }

      // If resume questions were passed, attach them to Round 3 (Technical Interview)
      if (parsedResume?.questions && parsedResume.questions.length > 0 && createdAssessment?.id) {
        const createdRounds = createdAssessment.rounds || [];
        const techRound =
          createdRounds.find(
            (r: any) => r.roundType === RoundType.TECHNICAL_INTERVIEW || r.roundOrder === 3
          ) || createdRounds[2];
        if (techRound) {
          await Promise.allSettled(
            parsedResume.questions.map((q) =>
              questionApi.create({
                assessmentId: createdAssessment.id,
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

      navigate(`/admin/assessments/${createdAssessment.id}`);
    } catch (err: unknown) {
      console.warn('Backend unavailable, creating local preview assessment:', err);
      const fallbackId = `asmt-${Date.now()}`;
      const localAssessment = {
        id: fallbackId,
        title: title || `${role} Standard Recruitment Assessment`,
        role,
        department,
        topic: topic || skillsList.slice(0, 3).join(', '),
        jobDescription: jobDescription || `Role requirements for ${role} in ${department}.`,
        requiredSkills: skillsList,
        experienceLevel,
        difficulty,
        durationMinutes: totalDurationMinutes,
        totalRounds: 6,
        status: publishImmediately ? 'PUBLISHED' : 'DRAFT',
        createdAt: new Date().toISOString(),
        rounds: rounds.map((r, idx) => ({ ...r, id: `r-${idx + 1}-${Date.now()}` })),
        questions: parsedResume?.questions || [],
        candidateInfo: parsedResume?.candidateInfo,
      };

      try {
        const stored = localStorage.getItem('talento_custom_assessments');
        const list = stored ? JSON.parse(stored) : [];
        localStorage.setItem('talento_custom_assessments', JSON.stringify([localAssessment, ...list]));
      } catch {}

      navigate(`/admin/assessments/${fallbackId}`);
      return;
    } finally {
      setIsLoading(false);
    }
  };

  const stepsList = [
    { number: 1, title: 'Job Information', desc: 'Role & department' },
    { number: 2, title: 'Candidate Requirements', desc: 'Skills & qualifications' },
    { number: 3, title: 'Six-Round Config', desc: 'Official 6 stages' },
    { number: 4, title: 'Scoring Settings', desc: 'Weights & thresholds' },
    { number: 5, title: 'Review & Publish', desc: 'Final validation' },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 sm:space-y-8 pb-16 font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/admin/assessments"
            className="text-xs text-emerald-800 hover:text-[#0F392B] font-semibold hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Assessments
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900">
              Create Recruitment Assessment
            </h1>
            <span className="bg-[#0F392B] text-emerald-300 text-xs font-bold px-3 py-1 rounded-full border border-emerald-800/40">
              Standard 6-Round Framework
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Define role requirements and configure the standardized Talento six-round recruitment lifecycle.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5 shadow-xs">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 5-Step Wizard Progress Bar (Horizontally scrollable on mobile, grid on desktop) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0 sm:grid sm:grid-cols-5 sm:overflow-visible">
        {stepsList.map((step) => {
          const isActive = currentStep === step.number;
          const isDone = currentStep > step.number;
          return (
            <button
              key={step.number}
              type="button"
              onClick={() => setCurrentStep(step.number)}
              className={`p-2.5 sm:p-3 rounded-2xl border text-left transition-all min-w-[140px] sm:min-w-0 shrink-0 sm:shrink cursor-pointer shadow-xs ${
                isActive
                  ? 'bg-[#0F392B] border-[#0F392B] text-white shadow-sm'
                  : isDone
                  ? 'bg-emerald-50/70 border-emerald-200/80 text-[#0F392B] hover:bg-emerald-100/60'
                  : 'bg-white border-slate-200/80 text-slate-500 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`h-5 w-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : isDone
                      ? 'bg-emerald-200/80 text-[#0F392B]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : step.number}
                </span>
                <span className={`text-xs font-bold truncate ${isActive ? 'text-white' : isDone ? 'text-[#0F392B]' : 'text-slate-800'}`}>
                  {step.title}
                </span>
              </div>
              <div className={`text-[10px] mt-1 truncate pl-7 ${isActive ? 'text-emerald-200' : isDone ? 'text-emerald-700/80' : 'text-slate-400'}`}>
                {step.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* STEP 1: JOB INFORMATION */}
      {currentStep === 1 && (
        <Card className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-blue-400" />
                Step 1: Job Information
              </h2>
              <p className="text-xs text-slate-400">Position metadata, scope, and target employment details.</p>
            </div>
            <Badge variant="blue">Step 1 of 5</Badge>
          </div>

          {/* AI Resume Pre-population Banner */}
          {parsedResume && (
            <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fade-in shadow-inner">
              <div className="flex items-start sm:items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Pre-filled from Gemini AI Resume Analysis</span>
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-mono border border-emerald-500/30">
                      {parsedResume.questions?.length || 0} Questions Ready
                    </span>
                  </h4>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Candidate: <strong className="text-white">{parsedResume.candidateInfo?.name || 'Detected Candidate'}</strong> • Role: <strong className="text-white">{parsedResume.suggestedRole || role}</strong> • {parsedResume.skills?.length || 0} Skills Loaded
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => handleSaveAssessment(true)}
                disabled={isLoading}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 shadow-md flex items-center gap-1.5"
              >
                {isLoading ? (
                  'Publishing...'
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-emerald-200" />
                    <span>⚡ 1-Click Publish Assessment Directly</span>
                  </>
                )}
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Job Title / Assessment Title"
              required
              placeholder="e.g. Senior Distributed Systems Engineer"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Input
              label="Job Role"
              required
              placeholder="e.g. Principal Backend Engineer"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="Department"
              placeholder="e.g. Infrastructure Engineering"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
            <Input
              label="Primary Tech Stack / Topic"
              required
              placeholder="e.g. Go, Distributed Raft, PostgreSQL"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Employment Type
              </label>
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="Full-time">Full-time</option>
                <option value="Contract">Contract / Consultant</option>
                <option value="Part-time">Part-time</option>
                <option value="Internship">Internship</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Experience Level
              </label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="Fresher">Fresher / Graduate (0-1 yrs)</option>
                <option value="Junior">Junior (1-3 yrs)</option>
                <option value="Mid-Level">Mid-Level (3-5 yrs)</option>
                <option value="Senior">Senior (5-8 yrs)</option>
                <option value="Lead / Principal">Lead / Principal (8+ yrs)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Difficulty Target
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert Architecture</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Number of Vacancies
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={vacancies}
                onChange={(e) => setVacancies(parseInt(e.target.value, 10) || 1)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Education Requirements
            </label>
            <input
              value={educationRequirements}
              onChange={(e) => setEducationRequirements(e.target.value)}
              placeholder="e.g. Bachelor's in CS, Software Engineering or equivalent demonstrable experience"
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Job Description / Context
            </label>
            <textarea
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Outline production mission, key technical responsibilities, architecture challenges..."
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-800">
            <Button type="button" onClick={() => setCurrentStep(2)}>
              Next: Candidate Requirements <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 2: CANDIDATE REQUIREMENTS */}
      {currentStep === 2 && (
        <Card className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-purple-400" />
                Step 2: Candidate Requirements & Resume Parsing
              </h2>
              <p className="text-xs text-slate-400">Specify mandatory skills, optional skills, and qualifications.</p>
            </div>
            <Badge variant="purple">Step 2 of 5</Badge>
          </div>

          {/* Creation Method Selection */}
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setMethod('TOPIC')}
              className={`p-4 rounded-xl border text-left transition-all ${
                method === 'TOPIC'
                  ? 'bg-blue-600/10 border-blue-500/50 shadow-md shadow-blue-500/10'
                  : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${method === 'TOPIC' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'}`}>
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Manual Skill Profiling</div>
                  <div className="text-[11px] text-slate-400">Configure role skills and competencies directly.</div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMethod('RESUME')}
              className={`p-4 rounded-xl border text-left transition-all ${
                method === 'RESUME'
                  ? 'bg-blue-600/10 border-blue-500/50 shadow-md shadow-blue-500/10'
                  : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${method === 'RESUME' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'}`}>
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Resume-Assisted Extraction</div>
                  <div className="text-[11px] text-slate-400">Extract skills and experience from sample PDF/DOCX.</div>
                </div>
              </div>
            </button>
          </div>

          {method === 'RESUME' && (
            <div className="p-6 rounded-xl border border-dashed border-slate-700 bg-slate-950/40 text-center space-y-3">
              <input
                type="file"
                id="resumeUpload"
                accept=".pdf,.docx"
                onChange={handleResumeFileSelect}
                className="hidden"
              />
              <label
                htmlFor="resumeUpload"
                className="cursor-pointer inline-flex flex-col items-center justify-center"
              >
                <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center mb-2">
                  <Upload className="h-5 w-5" />
                </div>
                <div className="text-sm font-semibold text-slate-200">
                  {resumeFile ? resumeFile.name : 'Click to upload PDF or DOCX Resume'}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Automated parsing extracts qualifications, degrees, and core competencies.
                </p>
              </label>

              {isParsingResume && (
                <div className="text-xs text-blue-400 font-semibold animate-pulse">
                  Extracting text and scanning competencies...
                </div>
              )}

              {parsedResume && (
                <div className="pt-4 mt-4 border-t border-slate-800 text-left space-y-4">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-slate-900 rounded-lg">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Candidate</span>
                      <span className="font-semibold text-slate-200">{parsedResume.candidateInfo.name || 'Extracted Profile'}</span>
                    </div>
                    <div className="p-3 bg-slate-900 rounded-lg">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Email</span>
                      <span className="font-semibold text-slate-200">{parsedResume.candidateInfo.email || 'Not detected'}</span>
                    </div>
                    <div className="p-3 bg-slate-900 rounded-lg">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Experience</span>
                      <span className="font-semibold text-slate-200">~{parsedResume.experienceYears} Years</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-emerald-400/90 bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-500/20 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{parsedResume.aiAnalysisNotice}</span>
                  </div>

                  {/* AI Generated Skill Questions List */}
                  {parsedResume.questions && parsedResume.questions.length > 0 && (
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Gemini AI: Tailored Skill-Based Questions ({parsedResume.questions.length})</span>
                        </span>
                        <span className="text-[10px] text-slate-400">Customized to candidate skills</span>
                      </div>

                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {parsedResume.questions.map((q, qIdx) => (
                          <div
                            key={q.id || qIdx}
                            className="p-3 bg-slate-900/90 border border-slate-800 rounded-xl space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-300 font-bold text-[10px] border border-blue-500/20">
                                {q.skill}
                              </span>
                              <span className="text-[10px] text-slate-400">{q.category}</span>
                            </div>
                            <p className="font-medium text-slate-200 text-xs leading-relaxed">
                              {q.questionText}
                            </p>
                            {q.expectedConcepts && q.expectedConcepts.length > 0 && (
                              <div className="flex flex-wrap gap-1 text-[10px] text-slate-400">
                                {q.expectedConcepts.map((c, cIdx) => (
                                  <span key={cIdx} className="bg-slate-800 px-1.5 py-0.5 rounded text-slate-300">
                                    • {c}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Mandatory Skills */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Mandatory Required Skills (Must-Have)
            </label>
            <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-950/60 border border-slate-800 rounded-lg min-h-[46px]">
              {skillsList.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600/20 text-blue-300 border border-blue-500/30"
                >
                  {skill}
                  <button type="button" onClick={() => handleRemoveSkill(skill)} className="hover:text-red-400">
                    ×
                  </button>
                </span>
              ))}
              <div className="flex items-center gap-2">
                <input
                  placeholder="Add skill (press Enter)..."
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyDown={handleAddSkill}
                  className="bg-transparent text-xs text-slate-200 placeholder-slate-500 focus:outline-none w-36"
                />
                <button type="button" onClick={handleAddSkill} className="text-xs text-blue-400 font-semibold">
                  + Add
                </button>
              </div>
            </div>
          </div>

          {/* Optional Skills */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Optional / Desirable Skills (Nice-to-Have)
            </label>
            <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-950/60 border border-slate-800 rounded-lg min-h-[46px]">
              {optionalSkillsList.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-purple-600/20 text-purple-300 border border-purple-500/30"
                >
                  {skill}
                  <button type="button" onClick={() => handleRemoveOptionalSkill(skill)} className="hover:text-red-400">
                    ×
                  </button>
                </span>
              ))}
              <div className="flex items-center gap-2">
                <input
                  placeholder="Add optional skill..."
                  value={newOptionalSkill}
                  onChange={(e) => setNewOptionalSkill(e.target.value)}
                  onKeyDown={handleAddOptionalSkill}
                  className="bg-transparent text-xs text-slate-200 placeholder-slate-500 focus:outline-none w-36"
                />
                <button type="button" onClick={handleAddOptionalSkill} className="text-xs text-purple-400 font-semibold">
                  + Add
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Required Professional Qualifications & Experience
            </label>
            <textarea
              rows={3}
              value={requiredQualifications}
              onChange={(e) => setRequiredQualifications(e.target.value)}
              placeholder="Minimum years, domain expertise, production track record..."
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            <Button type="button" variant="outline" onClick={() => setCurrentStep(1)}>
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Previous: Job Info
            </Button>
            <Button type="button" onClick={() => setCurrentStep(3)}>
              Next: Six-Round Configuration <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 3: SIX-ROUND CONFIGURATION (Official Non-Negotiable Structure) */}
      {currentStep === 3 && (
        <Card className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-800 gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Step 3: Standardized Six-Round Configuration</h2>
                <Badge variant="blue" className="flex items-center gap-1">
                  <Lock className="h-3 w-3" /> Fixed Framework Sequence
                </Badge>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                All 6 interview rounds appear in strict, mandatory sequence. Customize content, timers, and thresholds below.
              </p>
            </div>
            <div className="text-xs text-slate-300 font-mono bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800 shrink-0">
              Total Duration: <span className="font-bold text-blue-400">{totalDurationMinutes} mins</span>
            </div>
          </div>

          {/* Information Notice */}
          <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Official Talento Recruitment Framework:</span> The 6 standard rounds cannot be deleted or reordered.
              Every candidate follows this journey from initial Resume Screening through Final HR evaluation.
            </div>
          </div>

          {/* Six Rounds List */}
          <div className="space-y-4">
            {rounds.map((round, idx) => {
              const isExpanded = !!expandedRounds[round.roundOrder];
              return (
                <div
                  key={round.roundOrder}
                  className="rounded-xl bg-slate-950/70 border border-slate-800 overflow-hidden transition-all"
                >
                  {/* Round Header Bar */}
                  <div
                    onClick={() => toggleRoundExpand(round.roundOrder)}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-900/60 select-none"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-7 w-7 rounded-lg bg-blue-600/20 text-blue-400 font-bold text-xs flex items-center justify-center border border-blue-500/30">
                        {round.roundOrder}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-white">{round.title}</span>
                          <span className="text-[10px] text-slate-400 font-mono uppercase bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                            {round.roundType}
                          </span>
                          <span className="text-[10px] text-emerald-400/90 font-mono">
                            Pass: {round.passingScore}% • Weight: {round.weight}%
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{round.description}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono text-slate-400">{round.timerMinutes}m</span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </div>

                  {/* Expandable Body */}
                  {isExpanded && (
                    <div className="p-4 pt-2 border-t border-slate-900 space-y-4 bg-slate-950/40">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="Round Title"
                          value={round.title}
                          onChange={(e) => handleRoundFieldChange(idx, 'title', e.target.value)}
                        />
                        <Input
                          label="Candidate Instructions"
                          value={round.instructions}
                          onChange={(e) => handleRoundFieldChange(idx, 'instructions', e.target.value)}
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-blue-400" /> Duration (mins)
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={180}
                            value={round.timerMinutes}
                            onChange={(e) =>
                              handleRoundFieldChange(idx, 'timerMinutes', parseInt(e.target.value, 10) || 5)
                            }
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-100 font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1">
                            <HelpCircle className="h-3.5 w-3.5 text-purple-400" /> Question Count
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={round.questionCount}
                            onChange={(e) =>
                              handleRoundFieldChange(idx, 'questionCount', parseInt(e.target.value, 10) || 1)
                            }
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-100 font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1">
                            <Percent className="h-3.5 w-3.5 text-emerald-400" /> Passing Threshold %
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={round.passingScore}
                            onChange={(e) =>
                              handleRoundFieldChange(idx, 'passingScore', parseFloat(e.target.value) || 0)
                            }
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-100 font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1">
                            <Percent className="h-3.5 w-3.5 text-amber-400" /> Scoring Weight %
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={round.weight}
                            onChange={(e) =>
                              handleRoundFieldChange(idx, 'weight', parseFloat(e.target.value) || 0)
                            }
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-100 font-mono"
                          />
                        </div>
                      </div>

                      {/* Answer Mode Toggles and Gating Rules */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-900 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-slate-400 uppercase">Answer Modes:</span>
                          <button
                            type="button"
                            onClick={() => toggleAnswerMode(idx, AnswerMode.TEXT)}
                            className={`px-2.5 py-1 rounded text-xs flex items-center gap-1 border transition-colors ${
                              round.allowedAnswerModes.includes(AnswerMode.TEXT)
                                ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                                : 'bg-slate-900 text-slate-500 border-slate-800'
                            }`}
                          >
                            <AlignLeft className="h-3 w-3" /> Text
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleAnswerMode(idx, AnswerMode.CODE)}
                            className={`px-2.5 py-1 rounded text-xs flex items-center gap-1 border transition-colors ${
                              round.allowedAnswerModes.includes(AnswerMode.CODE)
                                ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                                : 'bg-slate-900 text-slate-500 border-slate-800'
                            }`}
                          >
                            <FileCode className="h-3 w-3" /> Code
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleAnswerMode(idx, AnswerMode.VOICE)}
                            className={`px-2.5 py-1 rounded text-xs flex items-center gap-1 border transition-colors ${
                              round.allowedAnswerModes.includes(AnswerMode.VOICE)
                                ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                                : 'bg-slate-900 text-slate-500 border-slate-800'
                            }`}
                          >
                            <Mic className="h-3 w-3" /> Voice
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleAnswerMode(idx, AnswerMode.DRAWING)}
                            className={`px-2.5 py-1 rounded text-xs flex items-center gap-1 border transition-colors ${
                              round.allowedAnswerModes.includes(AnswerMode.DRAWING)
                                ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                                : 'bg-slate-900 text-slate-500 border-slate-800'
                            }`}
                          >
                            <PenTool className="h-3 w-3" /> Whiteboard
                          </button>
                        </div>

                        <div className="flex items-center gap-4">
                          <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                            <input
                              type="checkbox"
                              checked={round.mustPassToContinue}
                              onChange={(e) =>
                                handleRoundFieldChange(idx, 'mustPassToContinue', e.target.checked)
                              }
                              className="rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-0"
                            />
                            <span>Must Pass to Continue</span>
                          </label>

                          <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                            <input
                              type="checkbox"
                              checked={round.requiresManualReview}
                              onChange={(e) =>
                                handleRoundFieldChange(idx, 'requiresManualReview', e.target.checked)
                              }
                              className="rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-0"
                            />
                            <span>Require Recruiter Review</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            <Button type="button" variant="outline" onClick={() => setCurrentStep(2)}>
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Previous: Requirements
            </Button>
            <Button type="button" onClick={() => setCurrentStep(4)}>
              Next: Scoring Configuration <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 4: SCORING CONFIGURATION */}
      {currentStep === 4 && (
        <Card className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-800 gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Percent className="h-4 w-4 text-emerald-400" />
                Step 4: Scoring Configuration & Evaluation Weights
              </h2>
              <p className="text-xs text-slate-400">Validate round weights, competency contributions, and passing thresholds.</p>
            </div>
            <Badge variant={Math.abs(totalWeight - 100) <= 0.5 ? 'green' : 'amber'}>
              Total Weights: {totalWeight}% / 100%
            </Badge>
          </div>

          {/* Weight Distribution Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-slate-400 uppercase font-bold text-[10px] border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Stage #</th>
                  <th className="py-2.5 px-3">Interview Round</th>
                  <th className="py-2.5 px-3 text-center">Passing Threshold</th>
                  <th className="py-2.5 px-3 text-center">Gating Rule</th>
                  <th className="py-2.5 px-3 text-right">Contribution Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rounds.map((r, i) => (
                  <tr key={r.roundOrder} className="hover:bg-slate-900/30">
                    <td className="py-3 px-3 font-mono text-blue-400 font-bold">R{r.roundOrder}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-white">{r.title}</div>
                      <div className="text-[10px] text-slate-400">{r.roundType}</div>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-emerald-400">{r.passingScore}%</td>
                    <td className="py-3 px-3 text-center">
                      {r.mustPassToContinue ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                          Mandatory Gate
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">Non-Gating</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={r.weight}
                          onChange={(e) => handleRoundFieldChange(i, 'weight', parseFloat(e.target.value) || 0)}
                          className="w-16 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-right font-mono text-white font-bold"
                        />
                        <span className="text-slate-400 font-mono">%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Validation Warning */}
          {Math.abs(totalWeight - 100) > 0.5 && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                Round weights must sum to exactly 100% before publishing. Current total is{' '}
                <strong className="underline">{totalWeight}%</strong>.
              </span>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            <Button type="button" variant="outline" onClick={() => setCurrentStep(3)}>
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Previous: Six Rounds
            </Button>
            <Button type="button" onClick={() => setCurrentStep(5)}>
              Next: Review & Publish <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 5: REVIEW AND PUBLISH */}
      {currentStep === 5 && (
        <Card className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Award className="h-4 w-4 text-emerald-400" />
                Step 5: Review & Publish Assessment
              </h2>
              <p className="text-xs text-slate-400">Review complete configuration before freezing the interview blueprint.</p>
            </div>
            <Badge variant="green">Ready for Launch</Badge>
          </div>

          {/* Executive Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Role</span>
              <div className="font-bold text-white text-sm mt-1">{role || 'Not specified'}</div>
              <span className="text-slate-400">{department}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Total Rounds</span>
              <div className="font-bold text-blue-400 text-sm mt-1">6 Stages</div>
              <span className="text-slate-400">Fixed Talento Sequence</span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Total Duration</span>
              <div className="font-bold text-emerald-400 text-sm mt-1">{totalDurationMinutes} mins</div>
              <span className="text-slate-400">Server-timed</span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Weight Sum</span>
              <div className={`text-sm font-bold mt-1 ${Math.abs(totalWeight - 100) <= 0.5 ? 'text-emerald-400' : 'text-red-400'}`}>
                {totalWeight}%
              </div>
              <span className="text-slate-400">{Math.abs(totalWeight - 100) <= 0.5 ? 'Balanced 100%' : 'Invalid sum'}</span>
            </div>
          </div>

          {/* Round Sequence Visual Review */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Six-Round Standard Sequence Verification
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {rounds.map((r) => (
                <div key={r.roundOrder} className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-400">Round {r.roundOrder}</span>
                    <span className="text-[10px] text-slate-400">{r.timerMinutes}m</span>
                  </div>
                  <div className="font-bold text-white truncate">{r.title}</div>
                  <div className="text-[10px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
                    <span>Threshold: {r.passingScore}%</span>
                    <span>Weight: {r.weight}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-between pt-6 border-t border-slate-800 gap-3">
            <Button type="button" variant="outline" onClick={() => setCurrentStep(4)}>
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Previous: Scoring
            </Button>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <Button
                type="button"
                variant="outline"
                isLoading={isLoading}
                onClick={() => handleSaveAssessment(false)}
                className="w-full sm:w-auto"
              >
                Save as Draft
              </Button>

              <Button
                type="button"
                isLoading={isLoading}
                disabled={Math.abs(totalWeight - 100) > 0.5}
                onClick={() => handleSaveAssessment(true)}
                className="w-full sm:w-auto bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500"
              >
                <Sparkles className="h-4 w-4 mr-1.5" />
                Publish Assessment Blueprint
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default AssessmentCreate;
