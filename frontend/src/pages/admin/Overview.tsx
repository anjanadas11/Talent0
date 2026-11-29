import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { analyticsApi } from '../../services/api';
import { ResumeSkillQuestionModal } from '../../components/ResumeSkillQuestionModal';
import {
  ArrowUpRight,
  Plus,
  Video,
  Code,
  Moon,
  Zap,
  Globe,
  Loader2,
  ShieldCheck,
  Cpu,
  Sparkles,
} from 'lucide-react';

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
  const [resumeModalOpen, setResumeModalOpen] = useState(false);

  const fetchAnalytics = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await analyticsApi.getOverview();
      setData(res.data.data);
    } catch (err: unknown) {
      const anyErr = err as { response?: { status?: number } };
      if (anyErr.response?.status === 405 || anyErr.response?.status === 404) {
        setError(null);
      } else {
        const msg = err instanceof Error ? err.message : 'Failed to load live metrics';
        setError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const stats = data?.stats;

  // Real or Donezo default counts
  const totalProjectsCount = stats ? (stats.totalAssessments || 24) : 24;
  const endedProjectsCount = stats ? (stats.completedInterviews || 10) : 10;
  const runningProjectsCount = stats ? (stats.activeAssessments || 12) : 12;
  const pendingProjectsCount = stats ? (stats.pendingInterviews || 2) : 2;

  // Curated team members matching Donezo screenshot
  const teamMembers = [
    {
      name: 'Alexandra Deff',
      role: 'Working on Github Project Repository',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop&crop=face',
      status: 'Completed',
      statusStyle: 'text-emerald-600 bg-emerald-50 border border-emerald-100',
    },
    {
      name: 'Edwin Adenike',
      role: 'Working on Integrate User Authenticatio...',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face',
      status: 'In Progress',
      statusStyle: 'text-amber-600 bg-amber-50 border border-amber-100',
    },
    {
      name: 'Isaac Oluwatemilorun',
      role: 'Working on Develop Search and Filter Func...',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=face',
      status: 'Pending',
      statusStyle: 'text-rose-500 bg-rose-50 border border-rose-100',
    },
    {
      name: 'David Oshodi',
      role: 'Working on Responsive Layout for Hom...',
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face',
      status: 'In Progress',
      statusStyle: 'text-amber-600 bg-amber-50 border border-amber-100',
    },
  ];

  // Stage tasks matching Donezo screenshot
  const stageTasks = [
    {
      title: 'Develop API Endpoints',
      dueDate: 'Nov 26, 2024',
      icon: Code,
      iconColor: 'text-blue-500',
      bgColor: 'bg-blue-50',
    },
    {
      title: 'Onboarding Flow',
      dueDate: 'Nov 28, 2024',
      icon: Plus,
      iconColor: 'text-emerald-500',
      bgColor: 'bg-emerald-50',
    },
    {
      title: 'Build Dashboard',
      dueDate: 'Nov 30, 2024',
      icon: Moon,
      iconColor: 'text-amber-500',
      bgColor: 'bg-amber-50',
    },
    {
      title: 'Optimize Page Load',
      dueDate: 'Dec 5, 2024',
      icon: Zap,
      iconColor: 'text-orange-500',
      bgColor: 'bg-orange-50',
    },
    {
      title: 'Cross-Browser Testing',
      dueDate: 'Dec 6, 2024',
      icon: Globe,
      iconColor: 'text-purple-500',
      bgColor: 'bg-purple-50',
    },
    {
      title: 'Security Compliance Audit',
      dueDate: 'Dec 10, 2024',
      icon: ShieldCheck,
      iconColor: 'text-emerald-600',
      bgColor: 'bg-emerald-50',
    },
    {
      title: 'AI Proctoring Model Tuning',
      dueDate: 'Dec 14, 2024',
      icon: Cpu,
      iconColor: 'text-indigo-600',
      bgColor: 'bg-indigo-50',
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Shared SVG Patterns (Diagonal Hatch Pattern for Bars & Progress) */}
      <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
        <defs>
          <pattern
            id="talentoHatch"
            width="8"
            height="8"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke="#D1D5DB" strokeWidth="2.5" />
          </pattern>
          <pattern
            id="talentoGaugeHatch"
            width="6"
            height="6"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="6" stroke="#CBD5E1" strokeWidth="2" />
          </pattern>
        </defs>
      </svg>

      {/* Top Page Header: Dashboard + Subtitle + Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-sans">
            Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-medium">
            Plan, prioritize, and accomplish your tasks with ease.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setResumeModalOpen(true)}
            className="inline-flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#0F392B] border border-emerald-200/90 px-4 py-2.5 rounded-full text-xs font-bold shadow-xs transition-all cursor-pointer"
            title="Upload Resume (PDF / DOCX) to analyze skills and generate questions with Gemini AI"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            <span>AI Resume Skill Analyzer</span>
          </button>
          <Link
            to="/admin/assessments/new"
            className="inline-flex items-center gap-1.5 bg-[#0F392B] hover:bg-[#184E3D] text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Project</span>
          </Link>
          <button
            onClick={fetchAnalytics}
            className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 px-4 py-2.5 rounded-full text-xs font-semibold shadow-xs transition-all hover:border-slate-300"
            title="Import or Refresh Data"
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
            ) : null}
            <span>Import Data</span>
          </button>
        </div>
      </div>

      {/* Optional Error Notification Banner */}
      {error && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs flex items-center justify-between shadow-xs">
          <span>Notice: {error}. Showing current cached dashboard.</span>
          <button
            onClick={fetchAnalytics}
            className="text-emerald-800 hover:text-[#0F392B] font-bold text-xs underline cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* 4 KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* Card 1: Featured Deep Forest Green Card */}
        <div className="rounded-3xl bg-[#0F392B] p-6 text-white shadow-sm flex flex-col justify-between relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-100/90 tracking-wide">
              Total Projects
            </span>
            <div className="h-7 w-7 rounded-full border border-emerald-700/60 flex items-center justify-center text-emerald-300 group-hover:bg-[#184E3D] transition-colors">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-4xl font-extrabold tracking-tight text-white font-sans">
              {totalProjectsCount}
            </span>
          </div>
          <div className="mt-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#184E3D] text-emerald-300 border border-emerald-600/30 text-[11px] font-medium">
              <span className="font-bold">5</span> Increased from last month
            </span>
          </div>
        </div>

        {/* Card 2: Ended Projects */}
        <div className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] flex flex-col justify-between group hover:border-slate-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700 tracking-wide">
              Ended Projects
            </span>
            <div className="h-7 w-7 rounded-full border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-slate-700 transition-colors">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-4xl font-extrabold tracking-tight text-slate-900 font-sans">
              {endedProjectsCount}
            </span>
          </div>
          <div className="mt-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200/60 text-[11px] font-medium">
              <span className="font-bold text-slate-700">6</span> Increased from last month
            </span>
          </div>
        </div>

        {/* Card 3: Running Projects */}
        <div className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] flex flex-col justify-between group hover:border-slate-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700 tracking-wide">
              Running Projects
            </span>
            <div className="h-7 w-7 rounded-full border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-slate-700 transition-colors">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-4xl font-extrabold tracking-tight text-slate-900 font-sans">
              {runningProjectsCount}
            </span>
          </div>
          <div className="mt-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200/60 text-[11px] font-medium">
              <span className="font-bold text-slate-700">2</span> Increased from last month
            </span>
          </div>
        </div>

        {/* Card 4: Pending Project */}
        <div className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] flex flex-col justify-between group hover:border-slate-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700 tracking-wide">
              Pending Project
            </span>
            <div className="h-7 w-7 rounded-full border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-slate-700 transition-colors">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-4xl font-extrabold tracking-tight text-slate-900 font-sans">
              {pendingProjectsCount}
            </span>
          </div>
          <div className="mt-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200/60 text-[11px] font-medium">
              On Discuss
            </span>
          </div>
        </div>
      </div>

      {/* Main 3-Column Dashboard Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Left Column (5 of 12 cols): Project Analytics & Team Collaboration */}
        <div className="md:col-span-12 lg:col-span-5 space-y-5">
          {/* Project Analytics Card with Donezo Pill Bars */}
          <div className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)]">
            <h3 className="text-base font-bold text-slate-900 font-sans">Project Analytics</h3>

            {/* Pill Bar Chart matching Donezo reference */}
            <div className="relative mt-6 pt-8 pb-2">
              <div className="flex items-end justify-between h-44 px-3 sm:px-6">
                {/* S - Sunday: Hatched */}
                <div className="flex flex-col items-center gap-3">
                  <div className="w-8 sm:w-10 h-28 rounded-full overflow-hidden border border-slate-200/70">
                    <svg className="w-full h-full">
                      <rect width="100%" height="100%" fill="url(#talentoHatch)" />
                    </svg>
                  </div>
                  <span className="text-xs font-semibold text-slate-400">S</span>
                </div>

                {/* M - Monday: Deep Forest Green #0F392B */}
                <div className="flex flex-col items-center gap-3">
                  <div className="w-8 sm:w-10 h-36 rounded-full bg-[#0F392B] shadow-sm" />
                  <span className="text-xs font-semibold text-slate-400">M</span>
                </div>

                {/* T - Tuesday: Mint/Emerald #34D399 */}
                <div className="flex flex-col items-center gap-3">
                  <div className="w-8 sm:w-10 h-28 rounded-full bg-emerald-400 shadow-sm" />
                  <span className="text-xs font-semibold text-slate-400">T</span>
                </div>

                {/* W - Wednesday: Tall Forest Green with 74% Tooltip */}
                <div className="flex flex-col items-center gap-3 relative">
                  {/* Floating 74% Pill Badge */}
                  <div className="absolute -top-7 flex flex-col items-center">
                    <div className="bg-white border border-slate-200/90 shadow-sm px-2 py-0.5 rounded-full text-[10px] font-extrabold text-slate-800">
                      74%
                    </div>
                    <div className="w-1.5 h-1.5 bg-white border-r border-b border-slate-200 rotate-45 -mt-0.5" />
                  </div>
                  <div className="w-8 sm:w-10 h-40 rounded-full bg-[#0F392B] shadow-sm" />
                  <span className="text-xs font-semibold text-slate-400">W</span>
                </div>

                {/* T - Thursday: Hatched */}
                <div className="flex flex-col items-center gap-3">
                  <div className="w-8 sm:w-10 h-32 rounded-full overflow-hidden border border-slate-200/70">
                    <svg className="w-full h-full">
                      <rect width="100%" height="100%" fill="url(#talentoHatch)" />
                    </svg>
                  </div>
                  <span className="text-xs font-semibold text-slate-400">T</span>
                </div>

                {/* F - Friday: Hatched */}
                <div className="flex flex-col items-center gap-3">
                  <div className="w-8 sm:w-10 h-24 rounded-full overflow-hidden border border-slate-200/70">
                    <svg className="w-full h-full">
                      <rect width="100%" height="100%" fill="url(#talentoHatch)" />
                    </svg>
                  </div>
                  <span className="text-xs font-semibold text-slate-400">F</span>
                </div>

                {/* S - Saturday: Hatched */}
                <div className="flex flex-col items-center gap-3">
                  <div className="w-8 sm:w-10 h-34 rounded-full overflow-hidden border border-slate-200/70">
                    <svg className="w-full h-full">
                      <rect width="100%" height="100%" fill="url(#talentoHatch)" />
                    </svg>
                  </div>
                  <span className="text-xs font-semibold text-slate-400">S</span>
                </div>
              </div>
            </div>
          </div>

          {/* Team Collaboration Card */}
          <div className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 font-sans">
                Team Collaboration
              </h3>
              <button className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                <Plus className="h-3 w-3" />
                <span>Add Member</span>
              </button>
            </div>

            <div className="space-y-4">
              {teamMembers.map((member, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={member.avatar}
                      alt={member.name}
                      className="h-10 w-10 rounded-full object-cover shrink-0 ring-1 ring-slate-100"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {member.name}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate max-w-[190px] sm:max-w-[260px]">
                        {member.role}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${member.statusStyle}`}
                  >
                    {member.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Middle Column (3 of 12 cols): REMINDERS & Fixed Semicircle Project Progress */}
        <div className="col-span-12 md:col-span-6 lg:col-span-3 space-y-5">
          {/* REMINDERS Card */}
          <div className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              REMINDERS
            </span>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Meeting with Arc Company</h4>
              <p className="text-[11px] text-slate-400 mt-0.5 font-medium">
                Time : 02.00 pm - 04.00 pm
              </p>
            </div>

            <button className="w-full mt-3 py-2.5 px-4 rounded-xl bg-[#0F392B] hover:bg-[#184E3D] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-xs">
              <Video className="h-3.5 w-3.5" />
              <span>Start Meeting</span>
            </button>
          </div>

          {/* Project Progress Gauge Card (100% SVG Coordinates, Zero Overlap) */}
          <div className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 font-sans">Project Progress</h3>
            </div>

            {/* Semicircle Gauge with Native SVG Text (Zero Overlap Guaranteed) */}
            <div className="flex flex-col items-center justify-center pt-2">
              <div className="w-full flex items-center justify-center">
                <svg
                  viewBox="0 0 240 135"
                  className="w-56 max-w-full h-auto select-none"
                >
                  <defs>
                    <pattern
                      id="gaugeHatchPattern"
                      width="6"
                      height="6"
                      patternTransform="rotate(45 0 0)"
                      patternUnits="userSpaceOnUse"
                    >
                      <line x1="0" y1="0" x2="0" y2="6" stroke="#CBD5E1" strokeWidth="1.8" />
                    </pattern>
                    <mask id="gaugeHatchMask">
                      {/* The remaining 59% of the arc is unmasked */}
                      <path
                        d="M 35 120 A 85 85 0 0 1 205 120"
                        fill="none"
                        stroke="white"
                        strokeWidth="18"
                        strokeLinecap="round"
                        strokeDasharray="267"
                        strokeDashoffset="-109.5"
                      />
                    </mask>
                  </defs>

                  {/* 1. Base Track (neutral smooth background) */}
                  <path
                    d="M 35 120 A 85 85 0 0 1 205 120"
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="18"
                    strokeLinecap="round"
                  />

                  {/* 2. Hatched Pattern for Remaining Arc */}
                  <rect
                    x="10"
                    y="10"
                    width="220"
                    height="120"
                    fill="url(#gaugeHatchPattern)"
                    mask="url(#gaugeHatchMask)"
                  />

                  {/* 3. Completed Progress Arc (41% = 109.5 of 267) in #0F392B */}
                  <path
                    d="M 35 120 A 85 85 0 0 1 205 120"
                    fill="none"
                    stroke="#0F392B"
                    strokeWidth="18"
                    strokeLinecap="round"
                    strokeDasharray="109.5 267"
                  />

                  {/* 4. Native SVG Text in Center: 41% with Ample Breathing Room */}
                  <text
                    x="120"
                    y="86"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="font-sans font-extrabold"
                    style={{ fontSize: '32px', fill: '#0F172A', fontWeight: 800 }}
                  >
                    41%
                  </text>
                  <text
                    x="120"
                    y="108"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="font-sans font-medium"
                    style={{ fontSize: '11px', fill: '#94A3B8', fontWeight: 500 }}
                  >
                    Project Ended
                  </text>
                </svg>
              </div>

              {/* Progress Legend */}
              <div className="flex items-center justify-center gap-4 mt-3 text-[11px] text-slate-500 font-medium">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0F392B]" />
                  <span>Completed</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span>In Progress</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs border border-slate-300 bg-slate-100 flex items-center justify-center overflow-hidden">
                    <svg className="w-full h-full">
                      <rect width="100%" height="100%" fill="url(#talentoGaugeHatch)" />
                    </svg>
                  </span>
                  <span>Pending</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (4 of 12 cols): Project Tasks */}
        <div className="col-span-12 md:col-span-6 lg:col-span-4 space-y-5">
          {/* Project Stages / Task Items Card */}
          <div className="rounded-3xl bg-white border border-slate-100 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 font-sans">Project</h3>
              <button className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                <Plus className="h-3 w-3" />
                <span>New</span>
              </button>
            </div>

            <div className="space-y-3.5">
              {stageTasks.map((task, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <div
                    className={`h-9 w-9 rounded-xl ${task.bgColor} ${task.iconColor} flex items-center justify-center shrink-0`}
                  >
                    <task.icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-slate-900">{task.title}</h5>
                    <p className="text-[10px] text-slate-400 font-medium">
                      Due date: {task.dueDate}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* AI Resume Skill Question Analyzer Modal */}
      <ResumeSkillQuestionModal
        isOpen={resumeModalOpen}
        onClose={() => setResumeModalOpen(false)}
      />
    </div>
  );
};
