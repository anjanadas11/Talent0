import React, { useEffect, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Link } from 'react-router-dom';
import { analyticsApi } from '../../services/api';
import {
  Users,
  ClipboardList,
  CheckCircle2,
  Clock,
  TrendingUp,
  Sparkles,
  ArrowUpRight,
  ShieldAlert,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
} from 'recharts';

interface AnalyticsData {
  stats: {
    totalCandidates: number;
    activeAssessments: number;
    totalAssessments: number;
    completedInterviews: number;
    pendingInterviews: number;
    averageScore: number;
    completionRate: number;
  };
  topCandidates: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    assessmentTitle: string;
    score: number;
    status: string;
  }>;
  roundPassRates: Array<{
    name: string;
    passRate: number;
  }>;
  monthlyTrends: Array<{
    month: string;
    candidates: number;
    avgScore: number;
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    resourceType: string;
    user: string;
    timestamp: string;
  }>;
}

export const Overview: React.FC = () => {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await analyticsApi.getOverview();
      setData(res.data.data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load live metrics';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  if (isLoading && !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] space-y-4">
        <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
        <p className="text-sm text-slate-400">Loading live platform metrics from PostgreSQL...</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-8 text-center space-y-4">
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 max-w-lg mx-auto">
          {error}
        </div>
        <Button onClick={fetchAnalytics} variant="outline" size="sm">
          <RefreshCw className="h-4 w-4 mr-2" /> Retry Connection
        </Button>
      </div>
    );
  }

  const stats = data?.stats || {
    totalCandidates: 0,
    activeAssessments: 0,
    totalAssessments: 0,
    completedInterviews: 0,
    pendingInterviews: 0,
    averageScore: 0,
    completionRate: 0,
  };

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            Talent Intelligence Overview
            <Badge variant="green" size="sm">Live PostgreSQL Aggregation</Badge>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time assessment pipeline, multi-round AI evaluations and proctoring telemetry.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={fetchAnalytics} variant="outline" size="sm" isLoading={isLoading}>
            <RefreshCw className="h-3.5 w-3.5 mr-1" />
            Refresh Data
          </Button>
          <Link to="/admin/assessments/new">
            <Button size="sm">
              <Sparkles className="h-3.5 w-3.5 mr-1" />
              New Assessment
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Stat Cards (Real Database Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card hover className="relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Total Candidates
            </span>
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{stats.totalCandidates}</span>
            <span className="text-xs font-semibold text-emerald-400 flex items-center">
              <TrendingUp className="h-3 w-3 mr-0.5" /> +100%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Stored in PostgreSQL candidate table</p>
        </Card>

        <Card hover className="relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Active Assessments
            </span>
            <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
              <ClipboardList className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{stats.activeAssessments}</span>
            <span className="text-xs font-semibold text-purple-400">
              {stats.totalAssessments} Total
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Published and ready for interviews</p>
        </Card>

        <Card hover className="relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Completed Interviews
            </span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{stats.completedInterviews}</span>
            <span className="text-xs text-slate-400">{stats.pendingInterviews} Pending</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">{stats.completionRate}% completion rate</p>
        </Card>

        <Card hover className="relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Average Candidate Score
            </span>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{stats.averageScore}</span>
            <span className="text-xs font-semibold text-amber-400">/ 100</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Rubric-weighted benchmark</p>
        </Card>
      </div>

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-100">Candidate Evaluation Trends</h3>
              <p className="text-xs text-slate-400">Monthly candidate volume and score averages</p>
            </div>
            <Badge variant="blue">Active Trend</Badge>
          </div>

          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.monthlyTrends || []}>
                <defs>
                  <linearGradient id="colorCand" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#f8fafc',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="candidates"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorCand)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-100">Round Pass Rates</h3>
              <p className="text-xs text-slate-400">Candidate success rate across rounds</p>
            </div>
          </div>

          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.roundPassRates || []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" domain={[0, 100]} stroke="#64748b" fontSize={11} />
                <YAxis
                  dataKey="name"
                  type="category"
                  stroke="#64748b"
                  fontSize={10}
                  width={90}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="passRate" fill="#6366f1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Top Candidates and Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-100">Top-Performing Candidates</h3>
            <Link to="/admin/candidates" className="text-xs text-blue-400 hover:underline flex items-center">
              View All <ArrowUpRight className="h-3 w-3 ml-0.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {data?.topCandidates && data.topCandidates.length > 0 ? (
              data.topCandidates.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-800/40 border border-slate-800 hover:border-slate-700 transition-colors"
                >
                  <div>
                    <div className="font-semibold text-sm text-slate-200">{c.name}</div>
                    <div className="text-xs text-slate-400">{c.role} • {c.email}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-emerald-400">{c.score}%</span>
                    <Badge variant={c.status === 'ADVANCE' ? 'green' : 'amber'}>
                      {c.status}
                    </Badge>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-xs text-slate-400">
                No candidate evaluations completed yet.
              </div>
            )}
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-100">Recent Platform Activities</h3>
            <Badge variant="slate">Audit Log</Badge>
          </div>

          <div className="space-y-3">
            {data?.recentActivities && data.recentActivities.length > 0 ? (
              data.recentActivities.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-800/40 border border-slate-800"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                      <ShieldAlert className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-200">{ev.action}</div>
                      <div className="text-[11px] text-slate-400">
                        {ev.user} • {new Date(ev.timestamp).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                  <Badge variant="blue">{ev.resourceType}</Badge>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-xs text-slate-400">
                No recent activity logged yet.
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
