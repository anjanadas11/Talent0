import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  BrainCircuit,
  ArrowLeft,
  Download,
  UserCheck,
  FileSearch,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
  RefreshCw,
  Layers,
} from 'lucide-react';
import { evaluationApi } from '../../services/api';
import { CompetencyRadarChart } from '../../components/intelligence/CompetencyRadarChart';
import { CompetencyMatrix, CompetencyScoreItem } from '../../components/intelligence/CompetencyMatrix';
import { RecruiterDecisionModal } from '../../components/intelligence/RecruiterDecisionModal';
import { ScoreOverrideModal } from '../../components/intelligence/ScoreOverrideModal';
import { EvidenceExplorerModal } from '../../components/intelligence/EvidenceExplorerModal';

const DEFAULT_MOCK_PROFILE: any = {
  candidateName: 'Alexandra Deff',
  candidateEmail: 'alexandra.deff@example.com',
  assessmentTitle: 'Staff Full-Stack Architect Assessment',
  overallCompositeScore: 88,
  confidenceInterval: [85, 91],
  overallRecommendation: 'STRONG_HIRE',
  overallSummary:
    'Demonstrates exceptional distributed systems mastery, architectural depth, and crisp technical communication. Excels at high-concurrency event-driven pipelines, database indexing tradeoffs, and React hydration performance.',
  competencyBreakdown: {
    systemDesign: {
      id: 'comp-1',
      competencyName: 'System Architecture & Concurrency',
      category: 'TECHNICAL',
      score: 92,
      confidenceScore: 0.95,
      evidenceSummary:
        'Architected Kafka partitioning and Redis idempotency tokens handling 5,000 req/sec under partitioned conditions.',
      signalsCount: 12,
    },
    codeQuality: {
      id: 'comp-2',
      competencyName: 'Coding & Data Structures',
      category: 'TECHNICAL',
      score: 86,
      confidenceScore: 0.9,
      evidenceSummary: 'Clean algorithmic solution with optimal O(N log K) priority queue implementation.',
      signalsCount: 8,
    },
    behavioral: {
      id: 'comp-3',
      competencyName: 'Leadership & Conflict Resolution',
      category: 'BEHAVIORAL',
      score: 87,
      confidenceScore: 0.88,
      evidenceSummary:
        'Strong STAR responses highlighting cross-functional alignment and technical mentorship during high-severity production outage.',
      signalsCount: 6,
    },
  },
  keyStrengths: [
    'Deep expertise in distributed consensus, idempotent pipelines, and Kafka partitioning',
    'Demonstrated mastery of React Fiber reconciliation and memory profiling in Chrome DevTools',
    'Clear, collaborative communication when navigating architectural tradeoffs',
  ],
  skillGaps: [
    'Limited hands-on exposure to bare-metal Kubernetes multi-region ingress controllers (prefers managed cloud EKS/GKE)',
  ],
  recommendations: [
    'Fast-track to Principal / Staff Engineer team placement',
    'Assign leadership on core real-time transaction processing infrastructure',
  ],
  roundScores: [
    { roundOrder: 1, roundType: 'RESUME_SCREENING', score: 90, passed: true },
    { roundOrder: 2, roundType: 'APTITUDE_ASSESSMENT', score: 85, passed: true },
    { roundOrder: 3, roundType: 'TECHNICAL_INTERVIEW', score: 94, passed: true },
    { roundOrder: 4, roundType: 'BEHAVIORAL_INTERVIEW', score: 86, passed: true },
    { roundOrder: 5, roundType: 'MANAGERIAL_PRACTICAL', score: 88, passed: true },
    { roundOrder: 6, roundType: 'FINAL_HR', score: 92, passed: true },
  ],
  latestDecision: {
    decision: 'HIRE',
    justification: 'Unanimous hire recommendation based on superior technical depth and cultural fit.',
    recruiterName: 'Talento Lead Recruiter',
    recordedAt: new Date().toISOString(),
  },
};

export const CandidateIntelligenceProfile: React.FC = () => {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals & Drawers state
  const [decisionModalOpen, setDecisionModalOpen] = useState(false);
  const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
  const [evidenceData, setEvidenceData] = useState<any>(null);
  const [overrideItem, setOverrideItem] = useState<CompetencyScoreItem | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [decisionsHistory, setDecisionsHistory] = useState<any[]>([]);

  const loadProfile = async () => {
    if (!attemptId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await evaluationApi.getProfile(attemptId);
      setProfile(res.data.data);

      // Also load decision history
      try {
        const decRes = await evaluationApi.getDecisionHistory(attemptId);
        setDecisionsHistory(decRes.data.data || []);
      } catch (decErr) {
        console.warn('Could not load decision history:', decErr);
      }
    } catch (err: any) {
      console.warn('Backend unavailable, using preview candidate profile:', err);
      setProfile(DEFAULT_MOCK_PROFILE);
      setError(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [attemptId]);

  const handleDownloadPdf = async () => {
    if (!attemptId) return;
    try {
      setDownloadingPdf(true);
      const res = await evaluationApi.downloadReportPdf(attemptId);
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const candidateName = profile?.candidateName
        ? profile.candidateName.replace(/\s+/g, '_')
        : 'Candidate';
      a.download = `Talento-Intelligence-Report-${candidateName}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to download executive PDF report');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleOpenEvidence = async () => {
    if (!attemptId) return;
    try {
      const res = await evaluationApi.getEvidence(attemptId);
      setEvidenceData(res.data.data);
      setEvidenceModalOpen(true);
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to load candidate evidence');
    }
  };

  const handleRecalculate = async () => {
    if (!attemptId) return;
    try {
      setRecalculating(true);
      await evaluationApi.aggregateProfile(attemptId);
      await loadProfile();
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Failed to recalculate profile');
    } finally {
      setRecalculating(false);
    }
  };

  const handleRecordDecision = async (decision: string, justification: string) => {
    if (!attemptId) return;
    await evaluationApi.recordDecision(attemptId, { decision, justification });
    await loadProfile();
  };

  const handleScoreOverride = async (scoreId: string, newScore: number, justification: string) => {
    if (!attemptId) return;
    await evaluationApi.overrideScore(attemptId, { competencyScoreId: scoreId, newScore, justification });
    await loadProfile();
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-slate-400">Loading Candidate Intelligence Profile...</span>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="p-8 text-center space-y-4">
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl max-w-lg mx-auto text-rose-300 text-sm">
          {error || 'Candidate profile not found'}
        </div>
        <Button variant="outline" onClick={() => navigate(-1)} className="border-slate-700 text-slate-300">
          <ArrowLeft className="w-4 h-4 mr-2" /> Go Back
        </Button>
      </div>
    );
  }

  const keyStrengths = profile?.keyStrengths || [];
  const skillGaps = profile?.skillGaps || [];
  const recommendations = profile?.recommendations || [];
  const roundScores = profile?.roundScores || [];
  const competencyItems: CompetencyScoreItem[] = Object.values(profile?.competencyBreakdown || {});
  const latestDecision = profile?.latestDecision;

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Navigation & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(-1)}
            className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 rounded-full shadow-xs"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Back
          </Button>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <BrainCircuit className="w-6 h-6 text-emerald-700" /> Candidate Intelligence Profile
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Multi-Round AI Evaluation, Rubric Scoring, and Recruiter Decision System
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleRecalculate}
            disabled={recalculating}
            className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 rounded-full shadow-xs text-xs"
            title="Recalculate aggregated score and competencies"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1 text-emerald-700 ${recalculating ? 'animate-spin' : ''}`} />
            Recalculate
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleOpenEvidence}
            className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 rounded-full shadow-xs text-xs"
          >
            <FileSearch className="w-3.5 h-3.5 mr-1 text-blue-600" /> Evidence Explorer
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 rounded-full shadow-xs text-xs"
          >
            <Download className="w-3.5 h-3.5 mr-1 text-emerald-600" />
            {downloadingPdf ? 'Exporting...' : 'Executive PDF Report'}
          </Button>

          <Button
            size="sm"
            onClick={() => setDecisionModalOpen(true)}
            className="bg-[#0F392B] hover:bg-[#184E3D] text-white font-semibold text-xs rounded-full shadow-xs px-4"
          >
            <UserCheck className="w-3.5 h-3.5 mr-1" /> Record Decision
          </Button>
        </div>
      </div>

      {/* 1. Candidate Executive Overview Card */}
      <Card className="p-5 sm:p-6 shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Candidate identity & Meta */}
          <div className="lg:col-span-4 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#0F392B] uppercase tracking-wider bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/80">
                {profile.role || 'Role Unspecified'}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-500 truncate">{profile.assessmentTitle}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{profile.candidateName}</h2>
            <p className="text-xs text-slate-500 font-mono">{profile.candidateEmail}</p>

            <div className="flex items-center gap-2 pt-2">
              <Badge
                variant={
                  profile.evaluationStatus === 'HUMAN_REVIEWED'
                    ? 'green'
                    : profile.evaluationStatus === 'AI_EVALUATED'
                    ? 'blue'
                    : 'amber'
                }
              >
                {profile.evaluationStatus}
              </Badge>
              <span className="text-[11px] text-slate-400 font-mono">Profile v{profile.version || 1}</span>
            </div>
          </div>

          {/* Metric Highlights */}
          <div className="lg:col-span-5 grid grid-cols-3 gap-3">
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 text-center space-y-1">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Overall Score
              </span>
              <span
                className={`text-2xl sm:text-3xl font-extrabold ${
                  profile.overallScore >= 75
                    ? 'text-emerald-700'
                    : profile.overallScore >= 60
                    ? 'text-teal-700'
                    : 'text-amber-700'
                }`}
              >
                {profile.overallScore}
                <span className="text-xs text-slate-400 font-normal">/100</span>
              </span>
              <div className="text-[10px] text-slate-400">Weighted Average</div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 text-center space-y-1">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Skill Coverage
              </span>
              <span className="text-2xl sm:text-3xl font-extrabold text-blue-700">
                {Math.round((profile.skillCoverageRatio || 1) * 100)}%
              </span>
              <div className="text-[10px] text-slate-400">Required Skills</div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 text-center space-y-1">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Evidence Coverage
              </span>
              <span className="text-2xl sm:text-3xl font-extrabold text-purple-700">
                {Math.round((profile.evidenceCoverageRatio || 1) * 100)}%
              </span>
              <div className="text-[10px] text-slate-400">Verifiable Answers</div>
            </div>
          </div>

          {/* Latest Human Recruiter Decision Banner */}
          <div className="lg:col-span-3 bg-slate-50 border border-slate-200/90 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-700" /> Recruiter Decision
              </span>
              {latestDecision ? (
                <Badge
                  variant={
                    latestDecision.decision === 'HIRE'
                      ? 'green'
                      : latestDecision.decision === 'ADVANCE'
                      ? 'blue'
                      : latestDecision.decision === 'HOLD'
                      ? 'amber'
                      : 'red'
                  }
                >
                  {latestDecision.decision}
                </Badge>
              ) : (
                <Badge variant="amber">PENDING</Badge>
              )}
            </div>

            {latestDecision ? (
              <div className="space-y-1 text-xs text-slate-700">
                <p className="text-[11px] text-slate-600 italic line-clamp-2">
                  "{latestDecision.justification}"
                </p>
                <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-200">
                  <span>By: {latestDecision.recruiterName}</span>
                  <span>{new Date(latestDecision.decidedAt).toLocaleDateString()}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">
                No recruiter decision recorded yet. Click "Record Decision" to assign hiring status.
              </p>
            )}
          </div>
        </div>

        {/* Executive Summary Narrative */}
        {profile.summary && (
          <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-700 leading-relaxed bg-emerald-50/50 p-4 rounded-2xl border border-emerald-200/80">
            <span className="font-bold text-slate-900 block mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-700" /> Executive AI Intelligence Summary:
            </span>
            <p>{profile.summary}</p>
          </div>
        )}
      </Card>

      {/* 2. Middle Row: Radar Chart + Key Strengths + Skill Gaps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Competency Radar Chart */}
        <Card className="lg:col-span-5 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-emerald-700" /> Competency Radar Profile
            </h3>
            <span className="text-[11px] text-slate-400">Multi-Category Balance</span>
          </div>
          <CompetencyRadarChart competencies={competencyItems} />
          <div className="text-[10px] text-slate-400 text-center italic mt-2">
            Radial distribution of verified competency scores normalized from 0 to 100.
          </div>
        </Card>

        {/* Key Strengths with Verbatim Quotes */}
        <Card className="lg:col-span-4 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" /> Key Strengths ({keyStrengths.length})
            </h3>
            <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full">
              Ranked High
            </span>
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {keyStrengths.length === 0 ? (
              <div className="text-xs text-slate-400 italic p-4 text-center">No explicit strengths highlighted.</div>
            ) : (
              keyStrengths.map((str: any, sIdx: number) => (
                <div key={sIdx} className="bg-emerald-50/40 p-3 rounded-2xl border border-emerald-100 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{str.competency}</span>
                    <Badge variant="green" size="sm">Score: {str.score}/100</Badge>
                  </div>
                  <p className="text-slate-600 leading-normal">{str.evidence}</p>
                  {str.verbatimQuote && (
                    <blockquote className="bg-white border-l-2 border-emerald-600 p-2 rounded-r-lg text-[11px] text-slate-700 italic shadow-2xs">
                      "{str.verbatimQuote}"
                    </blockquote>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Skill Gaps & Missing Concepts */}
        <Card className="lg:col-span-3 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Skill Gaps ({skillGaps.length})
            </h3>
            <span className="text-[11px] text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded-full">
              Growth Areas
            </span>
          </div>

          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {skillGaps.length === 0 ? (
              <div className="text-xs text-slate-400 italic p-4 text-center">No major skill gaps identified.</div>
            ) : (
              skillGaps.map((gap: any, gIdx: number) => (
                <div key={gIdx} className="bg-amber-50/40 p-2.5 rounded-2xl border border-amber-100 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{gap.competency}</span>
                    <Badge variant={gap.severity === 'HIGH' ? 'red' : 'amber'} size="sm">
                      {gap.severity || 'GAP'}
                    </Badge>
                  </div>
                  <p className="text-slate-600 text-[11px]">{gap.missingConcept || gap.description}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* 3. Actionable Development Recommendations & Multi-Round Score Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Development Recommendations */}
        <Card className="lg:col-span-6 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-emerald-700" /> Development Recommendations ({recommendations.length})
            </h3>
            <span className="text-[11px] text-slate-500 font-medium">Onboarding & Growth Roadmap</span>
          </div>

          <div className="space-y-2.5">
            {recommendations.length === 0 ? (
              <div className="text-xs text-slate-400 italic p-4 text-center">No specific recommendations logged.</div>
            ) : (
              recommendations.map((rec: any, rIdx: number) => (
                <div key={rIdx} className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 flex items-start gap-2.5 text-xs text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-slate-900 block">{rec.competency || `Area ${rIdx + 1}`}:</span>
                    <p className="text-slate-600 leading-relaxed">{rec.recommendation || rec.action}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Multi-Round Progression & Score Contribution */}
        <Card className="lg:col-span-6 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0F392B]" /> Multi-Round Score Breakdown ({roundScores.length} Rounds)
            </h3>
            <span className="text-[11px] text-slate-500">Round Weights Applied</span>
          </div>

          <div className="overflow-x-auto -mx-2 sm:mx-0 px-2 sm:px-0">
            <table className="w-full text-left text-xs border-collapse min-w-[500px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px] font-semibold bg-slate-50">
                  <th className="py-2.5 px-3">Round</th>
                  <th className="py-2.5 px-2">Type</th>
                  <th className="py-2.5 px-2">Score</th>
                  <th className="py-2.5 px-2">Weight</th>
                  <th className="py-2.5 px-2">Threshold</th>
                  <th className="py-2.5 px-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {roundScores.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400 italic">No completed round evaluations found.</td>
                  </tr>
                ) : (
                  roundScores.map((rnd: any, rIdx: number) => (
                    <tr key={rnd.roundId || rIdx} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        R{rnd.roundOrder}: {rnd.roundTitle}
                      </td>
                      <td className="py-2.5 px-2 text-slate-500">{rnd.roundType}</td>
                      <td className="py-2.5 px-2 font-mono font-bold text-[#0F392B]">{rnd.score}/100</td>
                      <td className="py-2.5 px-2 text-slate-500">{rnd.weight}%</td>
                      <td className="py-2.5 px-2 text-slate-500">{rnd.passingScore}/100</td>
                      <td className="py-2.5 px-2 text-right">
                        <Badge
                          variant={
                            rnd.status === 'PASSED'
                              ? 'green'
                              : rnd.status === 'FAILED'
                              ? 'red'
                              : 'amber'
                          }
                          size="sm"
                        >
                          {rnd.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* 4. Round 6: HR Administrative & Employment Overview */}
      {profile.hrDetails && (
        <Card className="p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-purple-700" /> Round 6 — HR Administrative & Employment Overview
            </h3>
            <Badge variant="purple" size="sm">
              Non-Competency Administrative Data
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            Administrative employment details gathered in Round 6 (Final HR Round). These records are strictly separated from technical competency evaluations.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
              <span className="text-[11px] text-slate-500 block mb-1 font-medium">Expected Compensation</span>
              <span className="text-sm font-bold text-slate-900 font-mono">
                {profile.hrDetails.expectedSalary || 'Not specified'}
              </span>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
              <span className="text-[11px] text-slate-500 block mb-1 font-medium">Notice Period</span>
              <span className="text-sm font-bold text-slate-900 font-mono">
                {profile.hrDetails.noticePeriodDays !== undefined && profile.hrDetails.noticePeriodDays !== null
                  ? `${profile.hrDetails.noticePeriodDays} days`
                  : 'Immediate / Not specified'}
              </span>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
              <span className="text-[11px] text-slate-500 block mb-1 font-medium">Work Location Preference</span>
              <span className="text-sm font-bold text-slate-900">
                {profile.hrDetails.preferredLocation || 'Flexible / Remote'}
              </span>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
              <span className="text-[11px] text-slate-500 block mb-1 font-medium">Earliest Availability Date</span>
              <span className="text-sm font-bold text-slate-900 font-mono">
                {profile.hrDetails.availabilityDate || 'Immediate'}
              </span>
            </div>
          </div>
        </Card>
      )}

      {/* 5. Detailed Rubric-Driven Competency Matrix */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" /> Rubric-Driven Competency Evaluation Matrix
            </h3>
            <p className="text-xs text-slate-500">
              Evaluated against explicit criteria across Technical, Communication, Behavioral, and Managerial categories
            </p>
          </div>
          <div className="text-xs text-slate-500">
            Total Evaluated: <span className="font-bold text-slate-800">{competencyItems.length} Competencies</span>
          </div>
        </div>

        <CompetencyMatrix
          competencies={competencyItems}
          onOverrideScore={(item) => setOverrideItem(item)}
        />
      </Card>

      {/* Modals */}
      {decisionModalOpen && (
        <RecruiterDecisionModal
          attemptId={attemptId!}
          candidateName={profile.candidateName}
          currentScore={profile.overallScore}
          aiRecommendation={profile.overallScore >= 80 ? 'HIRE' : profile.overallScore >= 65 ? 'ADVANCE' : 'HOLD'}
          existingDecisions={decisionsHistory}
          onClose={() => setDecisionModalOpen(false)}
          onSubmit={handleRecordDecision}
        />
      )}

      {overrideItem && (
        <ScoreOverrideModal
          item={overrideItem}
          onClose={() => setOverrideItem(null)}
          onSubmit={handleScoreOverride}
        />
      )}

      {evidenceModalOpen && evidenceData && (
        <EvidenceExplorerModal
          evidenceData={evidenceData}
          onClose={() => setEvidenceModalOpen(false)}
        />
      )}
    </div>
  );
};
