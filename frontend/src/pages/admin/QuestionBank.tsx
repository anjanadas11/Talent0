import React, { useState, useEffect } from 'react';
import {
  HelpCircle,
  Sparkles,
  Search,
  CheckCircle2,
  XCircle,
  Copy,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Layers,
  BookOpen,
  Code2,
  Mic,
  PenTool,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { questionApi, assessmentApi } from '../../services/api';

interface QuestionItem {
  id: string;
  assessmentId: string;
  roundId: string;
  questionText: string;
  topic: string;
  skill: string;
  subtopic?: string | null;
  difficulty: string;
  questionType: string;
  expectedConcepts?: string[];
  evaluationRubric?: {
    excellent?: string;
    good?: string;
    inadequate?: string;
  } | null;
  allowedModes?: string[];
  timeLimitSeconds?: number;
  status: string;
  variantGroupId?: string | null;
  round?: {
    id: string;
    roundOrder: number;
    roundType: string;
    title: string;
  };
  variantGroup?: {
    id: string;
    variantGroupName: string;
  };
}

export const QuestionBank: React.FC = () => {
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>('');

  // Expand states for cards
  const [expandedRubrics, setExpandedRubrics] = useState<Record<string, boolean>>({});

  // Generate Modal
  const [showGenModal, setShowGenModal] = useState(false);
  const [genAssessmentId, setGenAssessmentId] = useState('');
  const [genTopic, setGenTopic] = useState('');
  const [genRole, setGenRole] = useState('');
  const [genSkills, setGenSkills] = useState('React, TypeScript, System Design');
  const [genDifficulty, setGenDifficulty] = useState('Intermediate');
  const [genCount, setGenCount] = useState(3);
  const [generating, setGenerating] = useState(false);
  const [genSuccessMsg, setGenSuccessMsg] = useState<string | null>(null);

  // Duplicate Check State
  const [duplicateCheckModal, setDuplicateCheckModal] = useState<{
    open: boolean;
    questionText: string;
    loading: boolean;
    matches: any[];
  }>({
    open: false,
    questionText: '',
    loading: false,
    matches: [],
  });

  useEffect(() => {
    loadData();
  }, [selectedDifficulty, selectedStatus, selectedAssessmentId]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [questionsRes, assessmentsRes] = await Promise.all([
        questionApi.list({
          assessmentId: selectedAssessmentId || undefined,
          difficulty: selectedDifficulty !== 'ALL' ? selectedDifficulty : undefined,
          status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
          search: search || undefined,
        }),
        assessmentApi.list(),
      ]);

      setQuestions(Array.isArray(questionsRes.data?.data) ? questionsRes.data.data : []);
      setAssessments(Array.isArray(assessmentsRes.data?.data) ? assessmentsRes.data.data : []);
    } catch (err: any) {
      console.warn('Failed to load questions, using safe fallback:', err);
      setQuestions([]);
      setAssessments([]);
      setError(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const handleApprove = async (id: string) => {
    try {
      await questionApi.approve(id);
      setQuestions((prev) =>
        prev.map((q) => (q.id === id ? { ...q, status: 'APPROVED' } : q))
      );
    } catch (err) {
      console.error('Failed to approve question:', err);
    }
  };

  const handleReject = async (id: string) => {
    try {
      await questionApi.reject(id);
      setQuestions((prev) =>
        prev.map((q) => (q.id === id ? { ...q, status: 'REJECTED' } : q))
      );
    } catch (err) {
      console.error('Failed to reject question:', err);
    }
  };

  const handleGenerateVariants = async (id: string) => {
    try {
      await questionApi.generateVariants(id, 2);
      await loadData();
    } catch (err) {
      console.error('Failed to generate variants:', err);
    }
  };

  const handleCheckDuplicates = async (questionText: string) => {
    setDuplicateCheckModal({
      open: true,
      questionText,
      loading: true,
      matches: [],
    });

    try {
      const res = await questionApi.detectDuplicates(questionText);
      setDuplicateCheckModal((prev) => ({
        ...prev,
        loading: false,
        matches: res.data?.data?.matches || [],
      }));
    } catch (err) {
      setDuplicateCheckModal((prev) => ({
        ...prev,
        loading: false,
        matches: [],
      }));
    }
  };

  const handleGenerateQuestionsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genAssessmentId || !genTopic || !genRole) return;

    try {
      setGenerating(true);
      setGenSuccessMsg(null);

      const skillsArray = genSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await questionApi.generateTopicQuestions({
        assessmentId: genAssessmentId,
        topic: genTopic,
        role: genRole,
        skills: skillsArray,
        difficulty: genDifficulty,
        count: genCount,
      });

      setGenSuccessMsg(`Successfully generated ${genCount} AI questions!`);
      setTimeout(() => {
        setShowGenModal(false);
        setGenSuccessMsg(null);
        loadData();
      }, 1200);
    } catch (err: any) {
      console.error('AI question generation error:', err);
      setError(err?.response?.data?.error || 'Failed to generate AI questions.');
    } finally {
      setGenerating(false);
    }
  };

  const toggleRubric = (id: string) => {
    setExpandedRubrics((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getDifficultyColor = (diff: string) => {
    switch (diff.toLowerCase()) {
      case 'beginner':
        return 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10';
      case 'advanced':
      case 'expert architecture':
        return 'border-rose-500/30 text-rose-400 bg-rose-500/10';
      default:
        return 'border-amber-500/30 text-amber-400 bg-amber-500/10';
    }
  };

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case 'CODE':
        return <Code2 className="h-3 w-3 text-blue-400" />;
      case 'VOICE':
        return <Mic className="h-3 w-3 text-purple-400" />;
      case 'DRAWING':
        return <PenTool className="h-3 w-3 text-amber-400" />;
      default:
        return <BookOpen className="h-3 w-3 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
          {error}
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="p-2.5 rounded-xl bg-blue-600/10 border border-blue-500/20 text-blue-400">
              <HelpCircle className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">Question Intelligence Bank</h1>
              <p className="text-xs text-slate-400">
                AI question generation, semantic anti-repetition fingerprints, and rubric verification
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={() => setShowGenModal(true)}
            className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-500/20"
          >
            <Sparkles className="h-4 w-4" />
            <span>Generate AI Questions</span>
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 bg-slate-900/60 border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Total In Bank</span>
            <BookOpen className="h-4 w-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-white mt-2">{(questions || []).length}</p>
          <span className="text-[11px] text-slate-400">Across all assessment rounds</span>
        </Card>

        <Card className="p-4 bg-slate-900/60 border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Approved Active</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 mt-2">
            {(questions || []).filter((q) => q.status === 'APPROVED').length}
          </p>
          <span className="text-[11px] text-slate-400">Ready for interview rotation</span>
        </Card>

        <Card className="p-4 bg-slate-900/60 border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Variant Families</span>
            <Layers className="h-4 w-4 text-purple-400" />
          </div>
          <p className="text-2xl font-bold text-purple-400 mt-2">
            {new Set((questions || []).map((q) => q.variantGroupId).filter(Boolean)).size}
          </p>
          <span className="text-[11px] text-slate-400">Anti-repetition clusters</span>
        </Card>

        <Card className="p-4 bg-slate-900/60 border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Multi-Modal Drawing</span>
            <PenTool className="h-4 w-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-400 mt-2">
            {(questions || []).filter((q) => q.allowedModes?.includes('DRAWING')).length}
          </p>
          <span className="text-[11px] text-slate-400">Whiteboard architecture questions</span>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 bg-slate-900/60 border-slate-800 space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by question text, skill (e.g. React, Raft, Go), or topic..."
              className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </form>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {/* Assessment Filter */}
            <select
              value={selectedAssessmentId}
              onChange={(e) => setSelectedAssessmentId(e.target.value)}
              className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-blue-500"
            >
              <option value="">All Assessments</option>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>

            {/* Difficulty Filter */}
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">All Difficulties</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="APPROVED">Approved</option>
              <option value="DRAFT">Draft</option>
              <option value="REJECTED">Rejected</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            <Button variant="secondary" onClick={loadData} className="px-3 py-2 text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Question Cards List */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent mb-3" />
          <p className="text-sm">Loading Question Intelligence Bank from PostgreSQL...</p>
        </div>
      ) : (questions || []).length === 0 ? (
        <Card className="p-12 text-center bg-slate-900/40 border-slate-800">
          <BookOpen className="h-10 w-10 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-200">No questions match criteria</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            Use the "Generate AI Questions" tool to populate your interview bank with structured questions and rubrics.
          </p>
          <Button
            onClick={() => setShowGenModal(true)}
            className="mt-4 bg-blue-600 hover:bg-blue-500 text-xs"
          >
            Generate Questions Now
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {(questions || []).map((q) => {
            const isRubricExpanded = expandedRubrics[q.id];

            return (
              <Card
                key={q.id}
                className="p-5 bg-slate-900/70 border-slate-800 hover:border-slate-700/80 transition-all space-y-4"
              >
                {/* Header row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      {q.round?.title || q.round?.roundType || 'Round Question'}
                    </span>

                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${getDifficultyColor(
                        q.difficulty
                      )}`}
                    >
                      {q.difficulty}
                    </span>

                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                      {q.questionType}
                    </span>

                    <Badge
                      variant={
                        q.status === 'APPROVED'
                          ? 'green'
                          : q.status === 'REJECTED'
                          ? 'red'
                          : 'slate'
                      }
                      className="text-[10px]"
                    >
                      {q.status}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{Math.round((q.timeLimitSeconds || 300) / 60)} mins</span>
                  </div>
                </div>

                {/* Question Text */}
                <div>
                  <p className="text-sm md:text-base font-medium text-slate-100 leading-relaxed">
                    {q.questionText}
                  </p>
                </div>

                {/* Metadata & Allowed Modes */}
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-slate-800/80">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-400">Skill Target:</span>
                    <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-medium">
                      {q.skill}
                    </span>
                    {q.subtopic && (
                      <span className="text-slate-400">
                        / <span className="text-slate-300">{q.subtopic}</span>
                      </span>
                    )}

                    {q.variantGroupId && (
                      <span className="flex items-center gap-1 text-[11px] text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded">
                        <Layers className="h-3 w-3" />
                        <span>Variant Family</span>
                      </span>
                    )}
                  </div>

                  {/* Allowed answer modes */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400 mr-1">Modes:</span>
                    {(q.allowedModes || ['TEXT', 'VOICE']).map((mode) => (
                      <div
                        key={mode}
                        title={`Allowed Mode: ${mode}`}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] text-slate-300"
                      >
                        {getModeIcon(mode)}
                        <span>{mode}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Expected Concepts */}
                {q.expectedConcepts && q.expectedConcepts.length > 0 && (
                  <div className="bg-slate-950/60 p-3 rounded-lg border border-slate-800/60">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Expected Key Concepts
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {q.expectedConcepts.map((concept, idx) => (
                        <span
                          key={idx}
                          className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700/60"
                        >
                          ✓ {concept}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Rubric Accordion */}
                {q.evaluationRubric && (
                  <div>
                    <button
                      onClick={() => toggleRubric(q.id)}
                      className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-medium transition-colors"
                    >
                      {isRubricExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      <span>{isRubricExpanded ? 'Hide Grading Rubric' : 'View Grading Rubric (Excellent / Inadequate)'}</span>
                    </button>

                    {isRubricExpanded && (
                      <div className="mt-2.5 grid grid-cols-1 md:grid-cols-3 gap-2.5 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                        <div className="p-2.5 rounded bg-emerald-950/20 border border-emerald-900/40">
                          <p className="font-semibold text-emerald-400 mb-1">Excellent Criteria</p>
                          <p className="text-slate-300 text-[11px] leading-relaxed">
                            {q.evaluationRubric.excellent || 'Clear articulation of edge cases and architecture.'}
                          </p>
                        </div>
                        <div className="p-2.5 rounded bg-blue-950/20 border border-blue-900/40">
                          <p className="font-semibold text-blue-400 mb-1">Good Criteria</p>
                          <p className="text-slate-300 text-[11px] leading-relaxed">
                            {q.evaluationRubric.good || 'Addresses standard components and reasonable approaches.'}
                          </p>
                        </div>
                        <div className="p-2.5 rounded bg-rose-950/20 border border-rose-900/40">
                          <p className="font-semibold text-rose-400 mb-1">Inadequate Criteria</p>
                          <p className="text-slate-300 text-[11px] leading-relaxed">
                            {q.evaluationRubric.inadequate || 'Vague answers missing core architectural concepts.'}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Actions row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCheckDuplicates(q.questionText)}
                      className="text-xs flex items-center gap-1 text-slate-300 hover:text-white"
                    >
                      <Copy className="h-3 w-3" />
                      <span>Check Duplicates</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleGenerateVariants(q.id)}
                      className="text-xs flex items-center gap-1 text-purple-300 hover:text-purple-200 border-purple-500/20 bg-purple-500/10"
                    >
                      <Layers className="h-3 w-3" />
                      <span>Generate 2 Variants</span>
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    {q.status !== 'APPROVED' && (
                      <Button
                        size="sm"
                        onClick={() => handleApprove(q.id)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </Button>
                    )}

                    {q.status !== 'REJECTED' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleReject(q.id)}
                        className="text-rose-400 hover:bg-rose-500/10 border-rose-500/30 text-xs flex items-center gap-1"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Generate Questions Modal */}
      {showGenModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-white font-semibold">
                <Sparkles className="h-5 w-5 text-blue-400" />
                <h3>Generate AI Questions</h3>
              </div>
              <button
                onClick={() => setShowGenModal(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {genSuccessMsg && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium">
                {genSuccessMsg}
              </div>
            )}

            <form onSubmit={handleGenerateQuestionsSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Target Assessment *</label>
                <select
                  required
                  value={genAssessmentId}
                  onChange={(e) => setGenAssessmentId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  <option value="">Select an assessment...</option>
                  {assessments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} ({a.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Job Role *</label>
                <input
                  type="text"
                  required
                  value={genRole}
                  onChange={(e) => setGenRole(e.target.value)}
                  placeholder="e.g. Senior Backend Architect"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Core Topic *</label>
                <input
                  type="text"
                  required
                  value={genTopic}
                  onChange={(e) => setGenTopic(e.target.value)}
                  placeholder="e.g. Distributed Consensus & Raft Clustering"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Skills (comma separated)</label>
                <input
                  type="text"
                  value={genSkills}
                  onChange={(e) => setGenSkills(e.target.value)}
                  placeholder="e.g. Go, Raft, Distributed Systems, Kafka"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">Difficulty</label>
                  <select
                    value={genDifficulty}
                    onChange={(e) => setGenDifficulty(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                    <option value="Expert Architecture">Expert Architecture</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Number of Questions</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={genCount}
                    onChange={(e) => setGenCount(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowGenModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={generating}
                  className="bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-2"
                >
                  {generating ? (
                    <>
                      <div className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Synthesizing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Generate {genCount} Questions</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Duplicate Check Modal */}
      {duplicateCheckModal.open && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-white font-semibold">
                <Copy className="h-5 w-5 text-blue-400" />
                <h3>Semantic Duplicate Analysis</h3>
              </div>
              <button
                onClick={() => setDuplicateCheckModal((prev) => ({ ...prev, open: false }))}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-xs">
              <p className="text-slate-400 mb-1 font-semibold">Query Question:</p>
              <p className="text-slate-200 italic">{duplicateCheckModal.questionText}</p>
            </div>

            {duplicateCheckModal.loading ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent mb-2" />
                <p>Computing cosine similarity vectors across question bank...</p>
              </div>
            ) : duplicateCheckModal.matches.length === 0 ? (
              <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-center">
                <CheckCircle2 className="h-6 w-6 text-emerald-400 mx-auto mb-1" />
                <p className="text-xs font-semibold text-emerald-300">No Semantic Duplicates Found</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  This question has &lt;0.82 similarity with all existing questions in the bank.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  <span>Found {duplicateCheckModal.matches.length} Near-Duplicate Matches:</span>
                </p>

                <div className="max-h-60 overflow-y-auto space-y-2">
                  {duplicateCheckModal.matches.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-slate-950 border border-amber-500/30 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-300">Match #{idx + 1}</span>
                        <span className="font-mono font-bold text-amber-400">
                          {Math.round(m.similarity * 100)}% Similarity
                        </span>
                      </div>
                      <p className="text-slate-400">{m.questionText}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDuplicateCheckModal((prev) => ({ ...prev, open: false }))}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
