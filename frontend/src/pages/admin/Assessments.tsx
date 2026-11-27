import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { assessmentApi } from '../../services/api';
import {
  ClipboardList,
  Sparkles,
  Search,
  AlertCircle,
  Loader2,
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

export const Assessments: React.FC = () => {
  const [assessments, setAssessments] = useState<AssessmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [error, setError] = useState<string | null>(null);

  const fetchAssessments = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params: Record<string, unknown> = {};
      if (search) params.search = search;
      if (statusFilter !== 'ALL') params.status = statusFilter;

      const res = await assessmentApi.list(params);
      setAssessments(res.data.data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load assessments';
      setError(msg);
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
        return <Badge variant="green">Published</Badge>;
      case AssessmentStatus.DRAFT:
        return <Badge variant="amber">Draft</Badge>;
      case AssessmentStatus.PAUSED:
        return <Badge variant="slate">Paused</Badge>;
      case AssessmentStatus.ARCHIVED:
        return <Badge variant="red">Archived</Badge>;
      default:
        return <Badge variant="slate">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            Assessment Management
            <Badge variant="blue">{assessments.length} Total</Badge>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Create, configure rounds, and dispatch AI assessments to candidates.
          </p>
        </div>

        <Link to="/admin/assessments/new">
          <Button size="md">
            <Sparkles className="h-4 w-4 mr-1.5" />
            Create Assessment
          </Button>
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full md:w-96">
            <Input
              placeholder="Search by title, role or topic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="py-2"
            />
            <Button type="submit" variant="secondary" size="md">
              <Search className="h-4 w-4" />
            </Button>
          </form>

          <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
            {['ALL', AssessmentStatus.PUBLISHED, AssessmentStatus.DRAFT, AssessmentStatus.PAUSED].map(
              (st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    statusFilter === st
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st}
                </button>
              )
            )}
          </div>
        </div>
      </Card>

      {/* Assessments List */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-16 space-y-3">
          <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
          <p className="text-sm text-slate-400">Loading assessments from PostgreSQL...</p>
        </div>
      ) : error ? (
        <Card className="p-8 text-center text-red-400">
          <AlertCircle className="h-8 w-8 mx-auto mb-2" />
          <p>{error}</p>
          <Button onClick={fetchAssessments} variant="outline" size="sm" className="mt-4">
            Retry
          </Button>
        </Card>
      ) : assessments.length === 0 ? (
        <Card className="p-12 text-center space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-blue-500/10 text-blue-400 mx-auto flex items-center justify-center">
            <ClipboardList className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-200">No assessments found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Get started by creating your first interview assessment using a job topic or by uploading a candidate resume.
            </p>
          </div>
          <Link to="/admin/assessments/new">
            <Button size="sm">
              <Sparkles className="h-4 w-4 mr-1.5" />
              Create Assessment Wizard
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {assessments.map((a) => (
            <Card key={a.id} hover className="flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-base text-slate-100 line-clamp-1">{a.title}</h3>
                  {getStatusBadge(a.status)}
                </div>

                <div className="text-xs font-medium text-blue-400">{a.role}</div>
                <p className="text-xs text-slate-400 line-clamp-2">{a.topic}</p>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-800/80">
                <div className="grid grid-cols-3 gap-2 text-center text-slate-300">
                  <div className="p-2 rounded-lg bg-slate-800/40">
                    <div className="text-[10px] uppercase text-slate-400 font-semibold">Rounds</div>
                    <div className="text-sm font-bold mt-0.5">{a.totalRounds}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-800/40">
                    <div className="text-[10px] uppercase text-slate-400 font-semibold">Duration</div>
                    <div className="text-sm font-bold mt-0.5">{a.durationMinutes}m</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-800/40">
                    <div className="text-[10px] uppercase text-slate-400 font-semibold">Invited</div>
                    <div className="text-sm font-bold mt-0.5">{a._count?.invitations || 0}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400">
                    Difficulty: <span className="text-slate-300 font-medium">{a.difficulty}</span>
                  </span>
                  <Link to={`/admin/assessments/${a.id}`}>
                    <Button variant="outline" size="sm">
                      Manage & Invite
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
