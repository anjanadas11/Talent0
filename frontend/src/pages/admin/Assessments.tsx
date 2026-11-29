import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { assessmentApi } from '../../services/api';
import { ResumeSkillQuestionModal } from '../../components/ResumeSkillQuestionModal';
import {
  ClipboardList,
  Sparkles,
  Search,
  AlertCircle,
  Loader2,
  Plus,
} from 'lucide-react';
import { AssessmentStatus } from '@talento/shared';

interface AssessmentItem {
  id: string;
  title: string;
  role: string;
  topic: string;
  difficulty: string;
  durationMinutes: number;
  totalRounds: number;
  status: AssessmentStatus;
  createdAt: string;
  createdBy?: { firstName: string; lastName: string };
  rounds?: Array<{ id: string; title: string; timerMinutes: number }>;
  _count?: { invitations: number; attempts: number };
}

const DEFAULT_MOCK_ASSESSMENTS: AssessmentItem[] = [
  {
    id: 'asmt-1',
    title: 'Staff Full-Stack Architect Assessment',
    role: 'Principal Engineer',
    topic: 'High-concurrency distributed systems, React hydration, PostgreSQL optimization, and event-driven architecture.',
    difficulty: 'HARD',
    durationMinutes: 60,
    totalRounds: 3,
    status: AssessmentStatus.PUBLISHED,
    createdAt: new Date().toISOString(),
    _count: { invitations: 14, attempts: 11 },
  },
  {
    id: 'asmt-2',
    title: 'Senior AI & ML Platform Engineer',
    role: 'Senior Machine Learning Engineer',
    topic: 'Large Language Model orchestration, vector embeddings, streaming inference, and Python microservices.',
    difficulty: 'HARD',
    durationMinutes: 45,
    totalRounds: 2,
    status: AssessmentStatus.PUBLISHED,
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    _count: { invitations: 8, attempts: 6 },
  },
  {
    id: 'asmt-3',
    title: 'Frontend UI/UX Systems Specialist',
    role: 'Senior Frontend Developer',
    topic: 'Modern design tokens, accessibility standards (WCAG AAA), Tailwind CSS architecture, and micro-frontends.',
    difficulty: 'MEDIUM',
    durationMinutes: 45,
    totalRounds: 2,
    status: AssessmentStatus.PUBLISHED,
    createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
    _count: { invitations: 19, attempts: 15 },
  },
  {
    id: 'asmt-4',
    title: 'DevOps & Site Reliability Lead',
    role: 'SRE / Cloud Architect',
    topic: 'Kubernetes multi-cluster orchestration, zero-trust network policies, Terraform IaC, and Datadog monitoring.',
    difficulty: 'HARD',
    durationMinutes: 60,
    totalRounds: 3,
    status: AssessmentStatus.DRAFT,
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    _count: { invitations: 0, attempts: 0 },
  },
];

export const Assessments: React.FC = () => {
  const [assessments, setAssessments] = useState<AssessmentItem[]>(DEFAULT_MOCK_ASSESSMENTS);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [resumeModalOpen, setResumeModalOpen] = useState(false);

  const fetchAssessments = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params: Record<string, unknown> = {};
      if (search) params.search = search;
      if (statusFilter !== 'ALL') params.status = statusFilter;

      const res = await assessmentApi.list(params);
      const items = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data?.data?.items)
        ? res.data.data.items
        : DEFAULT_MOCK_ASSESSMENTS;
      setAssessments(items);
    } catch {
      // In static preview mode or offline, use sample mock assessment list combined with any locally created assessments
      try {
        const stored = localStorage.getItem('talento_custom_assessments');
        const custom = stored ? JSON.parse(stored) : [];
        const combined = [
          ...custom,
          ...DEFAULT_MOCK_ASSESSMENTS.filter((m) => !custom.some((c: any) => c.id === m.id)),
        ];
        setAssessments(combined);
      } catch {
        setAssessments(DEFAULT_MOCK_ASSESSMENTS);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAssessments();
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAssessments();
  };

  const getStatusBadge = (status: AssessmentStatus) => {
    switch (status) {
      case AssessmentStatus.PUBLISHED:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            Published
          </span>
        );
      case AssessmentStatus.DRAFT:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            Draft
          </span>
        );
      case AssessmentStatus.PAUSED:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            Paused
          </span>
        );
      case AssessmentStatus.ARCHIVED:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            Archived
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  const assessmentList = Array.isArray(assessments) ? assessments : [];

  return (
    <div className="space-y-6 font-sans">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2.5">
            Assessment Management
            <span className="bg-[#0F392B] text-emerald-300 text-xs font-bold px-3 py-1 rounded-full border border-emerald-800/40">
              {assessmentList.length} Total
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-medium">
            Create, configure multi-round rubrics, and dispatch AI assessments to candidates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setResumeModalOpen(true)}
            className="inline-flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#0F392B] border border-emerald-200/90 px-4 py-2.5 rounded-full text-xs font-bold shadow-xs transition-all cursor-pointer"
            title="Upload Resume to Generate Skill-Based Questions with Gemini AI"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            <span>AI Resume Skill Analyzer</span>
          </button>
          <Link
            to="/admin/assessments/new"
            className="inline-flex items-center gap-1.5 bg-[#0F392B] hover:bg-[#184E3D] text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Assessment</span>
          </Link>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-100 rounded-3xl p-4 shadow-[0_4px_20px_rgba(0,0,0,0.02)]">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full md:w-96">
            <Input
              placeholder="Search by title, role or topic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="py-2 text-xs"
            />
            <button
              type="submit"
              className="bg-[#0F392B] hover:bg-[#184E3D] text-white p-2.5 rounded-xl transition-all cursor-pointer shadow-xs"
              title="Search"
            >
              <Search className="h-4 w-4" />
            </button>
          </form>

          <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto">
            {['ALL', AssessmentStatus.PUBLISHED, AssessmentStatus.DRAFT, AssessmentStatus.PAUSED].map(
              (st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#0F392B] text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Assessments List */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-16 space-y-3">
          <Loader2 className="h-8 w-8 text-[#0F392B] animate-spin" />
          <p className="text-sm text-slate-400">Loading assessments...</p>
        </div>
      ) : error ? (
        <div className="bg-white border border-slate-100 rounded-3xl p-8 text-center text-rose-500 shadow-sm space-y-3">
          <AlertCircle className="h-8 w-8 mx-auto mb-2 text-rose-500" />
          <p className="text-xs">{error}</p>
          <Button onClick={fetchAssessments} variant="outline" size="sm">
            Retry
          </Button>
        </div>
      ) : assessmentList.length === 0 ? (
        <div className="bg-white border border-slate-100 rounded-3xl p-12 text-center space-y-4 shadow-sm">
          <div className="h-14 w-14 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
            <ClipboardList className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-800">No assessments found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Get started by creating your first interview assessment using a job topic or by uploading a candidate resume.
            </p>
          </div>
          <Link
            to="/admin/assessments/new"
            className="inline-flex items-center gap-1.5 bg-[#0F392B] hover:bg-[#184E3D] text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-xs"
          >
            <Sparkles className="h-4 w-4" />
            <span>Create Assessment Wizard</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {assessmentList.map((a) => (
            <div
              key={a.id}
              className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] flex flex-col justify-between hover:border-slate-200 transition-all space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-sm text-slate-900 line-clamp-1">{a.title}</h3>
                  {getStatusBadge(a.status)}
                </div>

                <div className="text-xs font-semibold text-emerald-700">{a.role}</div>
                <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{a.topic}</p>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="grid grid-cols-3 gap-2 text-center text-slate-700">
                  <div className="p-2 rounded-2xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] uppercase text-slate-400 font-bold tracking-wider">Rounds</div>
                    <div className="text-sm font-extrabold mt-0.5 text-slate-900">{a.totalRounds}</div>
                  </div>
                  <div className="p-2 rounded-2xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] uppercase text-slate-400 font-bold tracking-wider">Duration</div>
                    <div className="text-sm font-extrabold mt-0.5 text-slate-900">{a.durationMinutes}m</div>
                  </div>
                  <div className="p-2 rounded-2xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] uppercase text-slate-400 font-bold tracking-wider">Invited</div>
                    <div className="text-sm font-extrabold mt-0.5 text-slate-900">{a._count?.invitations || 0}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400 font-medium">
                    Difficulty: <span className="text-slate-800 font-bold">{a.difficulty}</span>
                  </span>
                  <Link
                    to={`/admin/assessments/${a.id}`}
                    className="inline-flex items-center text-xs font-semibold px-3.5 py-1.5 rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Manage & Invite
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI Resume Skill Question Analyzer Modal */}
      <ResumeSkillQuestionModal
        isOpen={resumeModalOpen}
        onClose={() => setResumeModalOpen(false)}
      />
    </div>
  );
};
