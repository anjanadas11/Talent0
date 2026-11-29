import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  History,
  FileQuestion,
  FileText,
  BrainCircuit,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { orchestrationApi, candidateApi } from '../../services/api';
import { ProctoringTimelineModal } from '../../components/ProctoringTimelineModal';

const MOCK_PROGRESSION_CANDIDATES = [
  {
    id: 'cand-1',
    firstName: 'Alexandra',
    lastName: 'Deff',
    email: 'alexandra.deff@example.com',
    role: 'Staff Full-Stack Architect',
    currentRoundOrder: 3,
    totalRounds: 3,
    status: 'COMPLETED',
    overallScore: 94.2,
    passingStatus: 'PASSED',
    rounds: [
      { id: 'rnd-1', roundOrder: 1, title: 'Foundations & Architecture', score: 96, status: 'PASSED' },
      { id: 'rnd-2', roundOrder: 2, title: 'Hands-on System Design', score: 92, status: 'PASSED' },
      { id: 'rnd-3', roundOrder: 3, title: 'Behavioral & Leadership', score: 95, status: 'PASSED' },
    ],
  },
  {
    id: 'cand-2',
    firstName: 'Edwin',
    lastName: 'Adenike',
    email: 'edwin.adenike@example.com',
    role: 'Senior AI Platform Engineer',
    currentRoundOrder: 2,
    totalRounds: 2,
    status: 'IN_PROGRESS',
    overallScore: 88.5,
    passingStatus: 'IN_PROGRESS',
    rounds: [
      { id: 'rnd-4', roundOrder: 1, title: 'LLM Orchestration & Python', score: 89, status: 'PASSED' },
      { id: 'rnd-5', roundOrder: 2, title: 'Streaming Vector Inference', score: 88, status: 'PENDING_REVIEW' },
    ],
  },
];

const MOCK_PENDING_REVIEWS = [
  {
    id: 'pr-1',
    attemptId: 'att-1',
    roundId: 'rnd-5',
    candidateName: 'Edwin Adenike',
    candidateEmail: 'edwin.adenike@example.com',
    assessmentTitle: 'Senior AI Platform Engineer',
    roundTitle: 'Streaming Vector Inference',
    roundOrder: 2,
    score: 88,
    proctoringFlags: 0,
    submittedAt: new Date().toISOString(),
  },
];

export const formatRoundTitle = (roundOrder: number, title?: string): string => {
  if (!title) return `Round ${roundOrder}`;
  const cleanTitle = title.replace(/^Round\s*\d+\s*[:\-–]\s*/i, '').trim();
  return `Round ${roundOrder}: ${cleanTitle}`;
};

export const RoundProgressionManagement: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [pendingReviews, setPendingReviews] = useState<any[]>([]);
  const [filterTab, setFilterTab] = useState<'ALL' | 'PENDING' | 'FAILED' | 'OVERRIDDEN'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Override Modal State
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [overrideDecision, setOverrideDecision] = useState<'OVERRIDE_PASS' | 'OVERRIDE_FAIL' | 'WAIVE'>('OVERRIDE_PASS');
  const [overrideReason, setOverrideReason] = useState('');
  const [adjustedScore, setAdjustedScore] = useState<number | ''>('');
  const [submittingOverride, setSubmittingOverride] = useState(false);

  // Candidate History Drawer State
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [candidateHistory, setCandidateHistory] = useState<any | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Proctoring Audit Modal State
  const [proctoringModalOpen, setProctoringModalOpen] = useState(false);
  const [selectedAttemptForProctoring, setSelectedAttemptForProctoring] = useState<string | null>(null);
  const [selectedAttemptTitle, setSelectedAttemptTitle] = useState<string | undefined>(undefined);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [candidatesRes, pendingRes] = await Promise.all([
        candidateApi.list({ limit: 50 }),
        orchestrationApi.getPendingReviews(),
      ]);

      const cItems = Array.isArray(candidatesRes?.data?.data?.items)
        ? candidatesRes.data.data.items
        : Array.isArray(candidatesRes?.data?.data)
        ? candidatesRes.data.data
        : MOCK_PROGRESSION_CANDIDATES;
      const pReviews = Array.isArray(pendingRes?.data?.data)
        ? pendingRes.data.data
        : MOCK_PENDING_REVIEWS;

      setCandidates(cItems);
      setPendingReviews(pReviews);
    } catch (err) {
      console.warn('Using mock progression data for preview:', err);
      setCandidates(MOCK_PROGRESSION_CANDIDATES);
      setPendingReviews(MOCK_PENDING_REVIEWS);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenOverride = (attemptId: string, roundId: string) => {
    setSelectedAttemptId(attemptId);
    setSelectedRoundId(roundId);
    setOverrideReason('');
    setAdjustedScore('');
    setOverrideDecision('OVERRIDE_PASS');
    setOverrideModalOpen(true);
  };

  const handleSubmitOverride = async () => {
    if (!selectedAttemptId || !selectedRoundId) return;
    if (!overrideReason.trim()) {
      alert('A mandatory justification reason is required for manual overrides.');
      return;
    }

    try {
      setSubmittingOverride(true);
      await orchestrationApi.recruiterOverride(selectedAttemptId, selectedRoundId, {
        decision: overrideDecision,
        reason: overrideReason.trim(),
        adjustedScore: adjustedScore !== '' ? Number(adjustedScore) : undefined,
      });

      setOverrideModalOpen(false);
      loadData();
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to submit override.');
    } finally {
      setSubmittingOverride(false);
    }
  };

  const handleViewCandidateHistory = async (candidateId: string) => {
    try {
      setLoadingHistory(true);
      setHistoryDrawerOpen(true);
      const res = await orchestrationApi.getCandidateHistory(candidateId);
      setCandidateHistory(res.data.data);
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to load candidate history.');
    } finally {
      setLoadingHistory(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-700" /> Round Progression & Recruiter Overrides
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 font-medium">
            Enforce dynamic passing thresholds, review borderline submissions, and audit manual progression overrides.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 rounded-full shadow-xs"
          >
            <RotateCcw className="w-4 h-4 mr-1.5" /> Refresh
          </Button>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pending Reviews</span>
            <span className="p-2 bg-purple-50 text-purple-700 rounded-xl border border-purple-100">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">{(pendingReviews || []).length}</div>
          <div className="text-xs text-purple-700 mt-1 font-medium">Requires recruiter approval</div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tracked Candidates</span>
            <span className="p-2 bg-blue-50 text-blue-700 rounded-xl border border-blue-100">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">{(candidates || []).length}</div>
          <div className="text-xs text-slate-500 mt-1">Across all assessment rounds</div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Progression Rules</span>
            <span className="p-2 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-sm font-bold text-slate-900 mt-2">Dynamic Gating</div>
          <div className="text-xs text-emerald-700 mt-1 font-medium">Server-Authoritative Enforcement</div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Audit Compliance</span>
            <span className="p-2 bg-teal-50 text-teal-700 rounded-xl border border-teal-100">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="text-sm font-bold text-slate-900 mt-2">100% Logged</div>
          <div className="text-xs text-teal-700 mt-1 font-medium">Mandatory reason required</div>
        </Card>
      </div>

      {/* Pending Reviews Section */}
      {(pendingReviews || []).length > 0 && (
        <Card className="p-5 border-purple-200/80 bg-purple-50/30 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-purple-600" /> Pending Recruiter Evaluations ({(pendingReviews || []).length})
            </h3>
            <span className="text-xs text-purple-700 font-semibold bg-purple-100/70 px-2.5 py-0.5 rounded-full">
              Action Required
            </span>
          </div>

          <div className="space-y-3">
            {(pendingReviews || []).map((pr) => (
              <div
                key={pr.id}
                className="bg-white border border-purple-100 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-sm font-bold text-slate-900">
                      {pr.attempt?.candidate?.firstName} {pr.attempt?.candidate?.lastName}
                    </span>
                    <span className="text-xs text-slate-500">({pr.attempt?.candidate?.email})</span>
                    <Badge className="bg-purple-50 text-purple-700 border border-purple-200 text-xs">
                      {formatRoundTitle(pr.roundOrder, pr.round?.title)}
                    </Badge>
                  </div>
                  <div className="text-xs text-slate-500">
                    Assessment: <span className="text-slate-800 font-medium">{pr.attempt?.assessment?.title}</span> •
                    Passing Threshold: <span className="text-slate-800 font-medium">{pr.passingScore}/100</span> •
                    Calculated Score: <span className="text-emerald-700 font-bold">{pr.score ?? 'N/A'}/100</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleOpenOverride(pr.attemptId, pr.roundId)}
                    className="bg-[#0F392B] hover:bg-[#184E3D] text-white text-xs px-3.5 rounded-full shadow-xs"
                  >
                    Evaluate & Override
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleViewCandidateHistory(pr.attempt?.candidate?.id)}
                    className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 text-xs rounded-full"
                  >
                    <History className="w-3.5 h-3.5 mr-1" /> History
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Main Progression Roster */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {(['ALL', 'PENDING', 'FAILED', 'OVERRIDDEN'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilterTab(tab)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                  filterTab === tab
                    ? 'bg-[#0F392B] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {tab === 'ALL' && 'All Candidates'}
                {tab === 'PENDING' && 'Pending Review'}
                {tab === 'FAILED' && 'Gated / Failed'}
                {tab === 'OVERRIDDEN' && 'Manual Overrides'}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search candidate name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200/90 rounded-full pl-9 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Candidate List */}
        {loading ? (
          <div className="p-8 text-center text-slate-400">Loading progression roster...</div>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
            <table className="w-full text-left text-xs min-w-[550px]">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-semibold border-b border-slate-200/80">
                <tr>
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Experience</th>
                  <th className="py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {candidates
                  .filter((c) =>
                    `${c.firstName} ${c.lastName} ${c.email}`
                      .toLowerCase()
                      .includes(searchQuery.toLowerCase())
                  )
                  .map((cand) => (
                    <tr key={cand.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {cand.firstName} {cand.lastName}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">{cand.email}</td>
                      <td className="py-3 px-4 text-slate-500">
                        {cand.experienceYears ? `${cand.experienceYears} yrs` : 'Not specified'}
                      </td>
                      <td className="py-3 px-4">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleViewCandidateHistory(cand.id)}
                          className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 text-xs px-3 py-1 rounded-full shadow-xs"
                        >
                          <History className="w-3.5 h-3.5 mr-1" /> View History & Rounds
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Recruiter Manual Override Modal */}
      {overrideModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <Card className="bg-white border border-slate-200/90 w-full max-w-lg p-6 shadow-2xl rounded-3xl text-slate-800">
            <h3 className="text-lg font-bold text-slate-900 mb-2 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700" /> Recruiter Manual Override
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              All overrides are cryptographically timestamped and logged in the immutable audit table.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Override Decision *
                </label>
                <select
                  value={overrideDecision}
                  onChange={(e: any) => setOverrideDecision(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                >
                  <option value="OVERRIDE_PASS">OVERRIDE_PASS (Grant pass & unlock next round)</option>
                  <option value="OVERRIDE_FAIL">OVERRIDE_FAIL (Disqualify / reject round)</option>
                  <option value="WAIVE">WAIVE (Waive requirement without penalty)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Adjusted Score (Optional)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="e.g. 75"
                  value={adjustedScore}
                  onChange={(e) => setAdjustedScore(e.target.value ? Number(e.target.value) : '')}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Justification Reason * (Mandatory for Audit Trail)
                </label>
                <textarea
                  rows={3}
                  placeholder="State the explicit business justification for overriding the AI / threshold decision..."
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-600 placeholder-slate-400"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setOverrideModalOpen(false)}
                  className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 rounded-full"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={submittingOverride || !overrideReason.trim()}
                  onClick={handleSubmitOverride}
                  className="bg-[#0F392B] hover:bg-[#184E3D] text-white font-semibold rounded-full shadow-xs px-4"
                >
                  {submittingOverride ? 'Saving...' : 'Apply & Log Override'}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Candidate History Drawer */}
      {historyDrawerOpen && candidateHistory && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex justify-end">
          <div className="bg-white border-l border-slate-200/90 w-full max-w-2xl h-full overflow-y-auto p-6 shadow-2xl space-y-6 text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-5 h-5 text-emerald-700" /> Candidate Assessment History
                </h3>
                <p className="text-xs text-slate-500">
                  {candidateHistory.candidate.firstName} {candidateHistory.candidate.lastName} (
                  {candidateHistory.candidate.email})
                </p>
              </div>
              <button
                onClick={() => setHistoryDrawerOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Previous Attempts & Round Decisions */}
            {loadingHistory ? (
              <div className="p-8 text-center text-slate-400">Loading candidate history...</div>
            ) : (
              <div>
              <h4 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-700" /> Assessment Attempts (
                {candidateHistory.attempts?.length || 0})
              </h4>

              {(!candidateHistory.attempts || candidateHistory.attempts.length === 0) ? (
                <div className="text-xs text-slate-500 italic">No previous attempts on record.</div>
              ) : (
                <div className="space-y-4">
                  {(candidateHistory.attempts || []).map((att: any) => (
                    <div
                      key={att.id}
                      className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3 shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-sm font-bold text-slate-900">
                            {att.assessment?.title}
                          </span>
                          <span className="text-xs text-slate-500 ml-2">
                            (Attempt #{att.attemptNumber} • Config v{att.configVersion || 1})
                          </span>
                        </div>
                        <Badge
                          className={`text-xs ${
                            att.passingStatus === true
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : att.passingStatus === false
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {att.status}
                        </Badge>
                      </div>

                      {/* Round Statuses */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/80">
                        {att.roundStatuses?.map((rs: any) => (
                          <div
                            key={rs.id}
                            className="bg-white p-3 rounded-xl border border-slate-200/70 text-xs space-y-1 shadow-xs"
                          >
                            <div className="flex items-center justify-between font-semibold text-slate-800">
                              <span>{formatRoundTitle(rs.roundOrder, rs.round?.title)}</span>
                              <span
                                className={
                                  rs.status === 'PASSED'
                                    ? 'text-emerald-700 font-bold'
                                    : rs.status === 'FAILED'
                                    ? 'text-rose-600 font-bold'
                                    : rs.status === 'UNDER_REVIEW'
                                    ? 'text-purple-700 font-bold'
                                    : 'text-slate-500'
                                }
                              >
                                {rs.status}
                              </span>
                            </div>
                            <div className="text-slate-500 flex items-center justify-between">
                              <span>Score: {rs.score ?? 'N/A'}/{rs.passingScore}</span>
                              {rs.isOverridden && (
                                <span className="text-amber-700 font-mono text-[10px] bg-amber-50 px-1 rounded">
                                  [Overridden]
                                </span>
                              )}
                            </div>
                            {rs.isOverridden && rs.overrideReason && (
                              <p className="text-[10px] text-amber-800 italic bg-amber-50/70 p-1 rounded">
                                Reason: {rs.overrideReason}
                              </p>
                            )}

                            {rs.status === 'FAILED' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenOverride(att.id, rs.roundId)}
                                className="w-full mt-1 border-emerald-800 text-[#0F392B] hover:bg-emerald-50 text-[10px] py-0.5 rounded-full"
                              >
                                Override Decision
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Proctoring & Intelligence Profile Action Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/80">
                        <span className="text-[11px] text-slate-500">
                          Flags: <span className="font-bold text-amber-700">{att.proctoringFlagsCount || 0}</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedAttemptForProctoring(att.id);
                              setSelectedAttemptTitle(att.assessment?.title);
                              setProctoringModalOpen(true);
                            }}
                            className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 text-xs px-2.5 py-1 rounded-full shadow-xs"
                          >
                            <ShieldAlert className="w-3.5 h-3.5 mr-1 text-amber-600" />
                            Proctoring
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => window.open(`/admin/candidates/${att.id}/intelligence`, '_blank')}
                            className="bg-[#0F392B] hover:bg-[#184E3D] text-white text-xs px-3 py-1 rounded-full shadow-xs"
                          >
                            <BrainCircuit className="w-3.5 h-3.5 mr-1" />
                            Intelligence Profile
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

            {/* Questions Previously Presented (Anti-Repetition Tracking) */}
            <div>
              <h4 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
                <FileQuestion className="w-4 h-4 text-cyan-400" /> Questions Previously Presented (
                {candidateHistory.questionsPresented?.length || 0})
              </h4>

              {(!candidateHistory.questionsPresented || candidateHistory.questionsPresented.length === 0) ? (
                <div className="text-xs text-slate-500 italic">No previous questions served.</div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {(candidateHistory.questionsPresented || []).map((qh: any) => (
                    <div
                      key={qh.id}
                      className="bg-slate-800/40 border border-slate-750 p-2.5 rounded text-xs text-slate-300"
                    >
                      <div className="flex items-center justify-between text-slate-400 text-[11px] mb-1 font-mono">
                        <span className="text-cyan-400">{qh.question?.skill || 'General'}</span>
                        <span>{new Date(qh.askedAt).toLocaleDateString()}</span>
                      </div>
                      <p className="text-slate-200 line-clamp-2">{qh.question?.questionText}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Proctoring Timeline Audit Modal */}
      {proctoringModalOpen && selectedAttemptForProctoring && (
        <ProctoringTimelineModal
          attemptId={selectedAttemptForProctoring}
          candidateName={
            candidateHistory
              ? `${candidateHistory.candidate.firstName} ${candidateHistory.candidate.lastName}`
              : undefined
          }
          assessmentTitle={selectedAttemptTitle}
          onClose={() => {
            setProctoringModalOpen(false);
            setSelectedAttemptForProctoring(null);
          }}
        />
      )}
    </div>
  );
};
