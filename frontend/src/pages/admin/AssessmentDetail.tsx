import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { assessmentApi, invitationApi } from '../../services/api';
import {
  ArrowLeft,
  Send,
  Copy,
  Check,
  Loader2,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { AssessmentStatus, AttemptStatus, RoundType } from '@talento/shared';

const DEFAULT_MOCK_INVITATIONS = [
  {
    id: 'inv-1',
    accessCode: 'TAL-849201',
    inviteToken: 'tok-preview-1',
    candidateEmail: 'alexandra.deff@example.com',
    candidateFirstName: 'Alexandra',
    candidateLastName: 'Deff',
    status: 'ACTIVE',
    expiresAt: new Date(Date.now() + 86400000 * 7).toISOString(),
    attempts: [{ status: 'IN_PROGRESS', overallScore: 84, currentRound: 3 }],
  },
  {
    id: 'inv-2',
    accessCode: 'TAL-392104',
    inviteToken: 'tok-preview-2',
    candidateEmail: 'marcus.chen@example.com',
    candidateFirstName: 'Marcus',
    candidateLastName: 'Chen',
    status: 'COMPLETED',
    expiresAt: new Date(Date.now() + 86400000 * 5).toISOString(),
    attempts: [{ status: 'COMPLETED', overallScore: 92, currentRound: 6 }],
  },
];

const saveAssessmentToLocal = (asmt: any) => {
  try {
    const stored = localStorage.getItem('talento_custom_assessments');
    const list = stored ? JSON.parse(stored) : [];
    const filtered = list.filter((a: any) => a.id !== asmt.id);
    localStorage.setItem('talento_custom_assessments', JSON.stringify([asmt, ...filtered]));
  } catch {}
};

const getFallbackAssessment = (asmtId: string) => {
  try {
    const stored = localStorage.getItem('talento_custom_assessments');
    if (stored) {
      const list = JSON.parse(stored);
      const found = list.find((a: any) => a.id === asmtId);
      if (found) return found;
    }
  } catch {}

  const isAI = asmtId === 'asmt-2';
  const isFrontend = asmtId === 'asmt-3';
  const isSRE = asmtId === 'asmt-4';

  const title = isAI
    ? 'Senior AI & ML Platform Engineer'
    : isFrontend
    ? 'Frontend UI/UX Systems Specialist'
    : isSRE
    ? 'DevOps & Site Reliability Lead'
    : 'Staff Full-Stack Architect Assessment';

  const role = isAI
    ? 'Senior Machine Learning Engineer'
    : isFrontend
    ? 'Senior Frontend Developer'
    : isSRE
    ? 'SRE / Cloud Architect'
    : 'Principal Engineer';

  const topic = isAI
    ? 'Large Language Model orchestration, vector embeddings, streaming inference, and Python microservices.'
    : isFrontend
    ? 'Modern design tokens, accessibility standards (WCAG AAA), Tailwind CSS architecture, and micro-frontends.'
    : isSRE
    ? 'Kubernetes multi-cluster orchestration, zero-trust network policies, Terraform IaC, and Datadog monitoring.'
    : 'High-concurrency distributed systems, React hydration, PostgreSQL optimization, and event-driven architecture.';

  return {
    id: asmtId,
    title,
    role,
    department: 'Engineering',
    topic,
    jobDescription: `Standard recruitment assessment evaluating engineering competence across the standardized six-round recruitment lifecycle for ${role}.`,
    difficulty: isFrontend ? 'MEDIUM' : 'HARD',
    durationMinutes: 120,
    totalRounds: 6,
    status: AssessmentStatus.PUBLISHED,
    createdAt: new Date().toISOString(),
    rounds: [
      {
        id: `r1-${asmtId}`,
        roundOrder: 1,
        roundType: RoundType.RESUME_SCREENING,
        title: 'Resume Screening',
        description: `Evaluate qualifications, professional experience, and resume match for ${role}.`,
        timerMinutes: 15,
        questionCount: 3,
        passingScore: 65,
        weight: 15,
        mustPassToContinue: false,
        allowedAnswerModes: ['TEXT', 'VOICE'],
      },
      {
        id: `r2-${asmtId}`,
        roundOrder: 2,
        roundType: RoundType.APTITUDE_ASSESSMENT,
        title: 'Aptitude / Assessment Round',
        description: 'Objective evaluation of logical reasoning, quantitative calculation, and analytical ability.',
        timerMinutes: 20,
        questionCount: 5,
        passingScore: 70,
        weight: 15,
        mustPassToContinue: false,
        allowedAnswerModes: ['TEXT'],
      },
      {
        id: `r3-${asmtId}`,
        roundOrder: 3,
        roundType: RoundType.TECHNICAL_INTERVIEW,
        title: 'Technical Interview',
        description: `Practical technical challenges tailored to ${topic.slice(0, 60)}. Solve challenges in the Monaco editor.`,
        timerMinutes: 30,
        questionCount: 4,
        passingScore: 70,
        weight: 25,
        mustPassToContinue: false,
        allowedAnswerModes: ['TEXT', 'CODE', 'DRAWING'],
      },
      {
        id: `r4-${asmtId}`,
        roundOrder: 4,
        roundType: RoundType.BEHAVIORAL_INTERVIEW,
        title: 'AI / HR Behavioral Interview',
        description: 'STAR methodology evaluating communication, teamwork, adaptability, and workplace readiness.',
        timerMinutes: 20,
        questionCount: 3,
        passingScore: 70,
        weight: 15,
        mustPassToContinue: false,
        allowedAnswerModes: ['TEXT', 'VOICE'],
      },
      {
        id: `r5-${asmtId}`,
        roundOrder: 5,
        roundType: RoundType.MANAGERIAL_PRACTICAL,
        title: 'Managerial / Practical Round',
        description: 'Real-world practical scenarios, leadership, technical decision-making, and prioritization.',
        timerMinutes: 25,
        questionCount: 3,
        passingScore: 70,
        weight: 15,
        mustPassToContinue: false,
        allowedAnswerModes: ['TEXT', 'VOICE', 'DRAWING'],
      },
      {
        id: `r6-${asmtId}`,
        roundOrder: 6,
        roundType: RoundType.FINAL_HR,
        title: 'Final HR Round',
        description: 'Employment expectations, compensation details, availability, and notice period.',
        timerMinutes: 15,
        questionCount: 3,
        passingScore: 60,
        weight: 15,
        mustPassToContinue: false,
        allowedAnswerModes: ['TEXT', 'VOICE'],
      },
    ],
  };
};

export const AssessmentDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  const [assessment, setAssessment] = useState<any>(null);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Invite modal state
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFirstName, setInviteFirstName] = useState('');
  const [inviteLastName, setInviteLastName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [isInviting, setIsInviting] = useState(false);
  const [inviteSuccessData, setInviteSuccessData] = useState<{
    accessCode: string;
    invitationUrl: string;
    candidateEmail: string;
  } | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchAssessmentData = async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const [resAssessment, resInvitations] = await Promise.all([
        assessmentApi.getById(id),
        invitationApi.listForAssessment(id),
      ]);
      setAssessment(resAssessment.data?.data || null);
      setInvitations(Array.isArray(resInvitations.data?.data) ? resInvitations.data.data : []);
    } catch (err: unknown) {
      console.warn('Backend unavailable, using fallback/stored assessment:', err);
      const fallback = getFallbackAssessment(id);
      setAssessment(fallback);

      try {
        const storedInvs = localStorage.getItem(`talento_invitations_${id}`);
        if (storedInvs) {
          setInvitations(JSON.parse(storedInvs));
        } else {
          setInvitations(DEFAULT_MOCK_INVITATIONS);
        }
      } catch {
        setInvitations(DEFAULT_MOCK_INVITATIONS);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAssessmentData();
  }, [id]);

  const handlePublish = async () => {
    if (!id) return;
    try {
      await assessmentApi.publish(id);
      fetchAssessmentData();
    } catch {
      // Offline / static preview fallback: update in-memory and local storage
      setAssessment((prev: any) => {
        if (!prev) return prev;
        const updated = { ...prev, status: AssessmentStatus.PUBLISHED };
        saveAssessmentToLocal(updated);
        return updated;
      });
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!id) return;
    try {
      await assessmentApi.updateStatus(id, newStatus);
      fetchAssessmentData();
    } catch {
      // Offline / static preview fallback: update in-memory and local storage
      setAssessment((prev: any) => {
        if (!prev) return prev;
        const updated = { ...prev, status: newStatus };
        saveAssessmentToLocal(updated);
        return updated;
      });
    }
  };

  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setIsInviting(true);

    const fallbackCode = `TAL-${Math.floor(100000 + Math.random() * 900000)}`;
    const fallbackToken = `tok-${Date.now()}`;
    const newLocalInvitation = {
      id: `inv-${Date.now()}`,
      accessCode: fallbackCode,
      inviteToken: fallbackToken,
      candidateEmail: inviteEmail,
      candidateFirstName: inviteFirstName,
      candidateLastName: inviteLastName,
      candidatePhone: invitePhone,
      maxAttempts: parseInt(maxAttempts.toString(), 10) || 1,
      attemptsUsed: 0,
      status: 'ACTIVE',
      expiresAt: new Date(
        Date.now() + 86400000 * parseInt(expiresInDays.toString(), 10)
      ).toISOString(),
      attempts: [],
    };

    try {
      const res = await invitationApi.create({
        assessmentId: id,
        candidateEmail: inviteEmail,
        candidateFirstName: inviteFirstName,
        candidateLastName: inviteLastName,
        candidatePhone: invitePhone,
        expiresInDays: parseInt(expiresInDays.toString(), 10),
        maxAttempts: parseInt(maxAttempts.toString(), 10),
      });

      const inv = res.data.data;
      setInviteSuccessData({
        accessCode: inv.accessCode,
        invitationUrl: `${window.location.origin}/invite/${inv.inviteToken}`,
        candidateEmail: inviteEmail,
      });

      // Refresh invitations list
      const resInvitations = await invitationApi.listForAssessment(id);
      setInvitations(resInvitations.data.data);
    } catch {
      // Static host fallback: persist to local list
      const nextInvs = [newLocalInvitation, ...invitations];
      setInvitations(nextInvs);
      try {
        localStorage.setItem(`talento_invitations_${id}`, JSON.stringify(nextInvs));
      } catch {}
      setInviteSuccessData({
        accessCode: fallbackCode,
        invitationUrl: `${window.location.origin}/invite/${fallbackToken}`,
        candidateEmail: inviteEmail,
      });
    } finally {
      setIsInviting(false);
    }
  };

  const handleRevoke = async (invitationId: string) => {
    if (!confirm('Are you sure you want to revoke this candidate invitation?')) return;
    try {
      await invitationApi.revoke(invitationId);
      if (id) {
        const resInvitations = await invitationApi.listForAssessment(id);
        setInvitations(resInvitations.data.data);
      }
    } catch {
      const nextInvs = invitations.filter((i) => i.id !== invitationId);
      setInvitations(nextInvs);
      try {
        localStorage.setItem(`talento_invitations_${id}`, JSON.stringify(nextInvs));
      } catch {}
    }
  };

  const copyToClipboard = (text: string, type: 'LINK' | 'CODE') => {
    navigator.clipboard.writeText(text);
    if (type === 'LINK') {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  if (isLoading && !assessment) {
    return (
      <div className="flex flex-col items-center justify-center p-20 space-y-3 font-sans">
        <Loader2 className="h-8 w-8 text-[#0F392B] animate-spin" />
        <p className="text-sm text-slate-500">Loading assessment details...</p>
      </div>
    );
  }

  // Graceful fallback safeguard: never leave user on an unrecoverable error card
  if (!assessment) {
    const fallback = getFallbackAssessment(id || 'asmt-1');
    return (
      <div className="max-w-6xl mx-auto space-y-8 pb-16 font-sans">
        <div className="flex items-center justify-between">
          <Link to="/admin/assessments" className="text-xs text-emerald-800 hover:text-[#0F392B] font-semibold hover:underline flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Assessments
          </Link>
          <Button size="sm" onClick={() => setAssessment(fallback)} className="bg-[#0F392B] hover:bg-[#184E3D] text-white rounded-full">
            Load Preview Assessment
          </Button>
        </div>
      </div>
    );
  }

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
    <div className="max-w-6xl mx-auto space-y-6 sm:space-y-8 pb-16 font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            to="/admin/assessments"
            className="text-xs text-emerald-800 hover:text-[#0F392B] font-semibold hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Assessments
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900">
              {assessment.title}
            </h1>
            {getStatusBadge(assessment.status)}
          </div>
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-700">{assessment.role}</span>
            <span>•</span>
            <span className="text-slate-600">{assessment.topic}</span>
            <span>•</span>
            <span className="text-[#0F392B] font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80">
              Difficulty: {assessment.difficulty}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {assessment.status === AssessmentStatus.DRAFT && (
            <Button
              onClick={handlePublish}
              size="sm"
              className="bg-[#0F392B] hover:bg-[#184E3D] text-white rounded-full shadow-xs"
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              Publish Assessment
            </Button>
          )}

          {assessment.status === AssessmentStatus.PUBLISHED && (
            <Button
              onClick={() => handleStatusChange(AssessmentStatus.PAUSED)}
              variant="secondary"
              size="sm"
              className="rounded-full shadow-xs"
            >
              Pause Intake
            </Button>
          )}

          {assessment.status === AssessmentStatus.PAUSED && (
            <Button
              onClick={() => handleStatusChange(AssessmentStatus.PUBLISHED)}
              variant="secondary"
              size="sm"
              className="rounded-full shadow-xs"
            >
              Resume Intake
            </Button>
          )}

          <Button
            onClick={() => {
              setInviteSuccessData(null);
              setIsInviteOpen(true);
            }}
            size="sm"
            className="bg-[#0F392B] hover:bg-[#184E3D] text-white rounded-full shadow-xs"
          >
            <Send className="h-3.5 w-3.5 mr-1.5" />
            Invite Candidate
          </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="p-4 sm:p-5">
          <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-400">
            Total Duration
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {assessment.durationMinutes}m
          </div>
          <span className="text-xs text-slate-500">Across {assessment.rounds?.length || 0} rounds</span>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-400">
            Candidates Invited
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {(invitations || []).length}
          </div>
          <span className="text-xs text-slate-500">Active access tokens</span>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-400">
            Target Experience
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {assessment.experienceLevel}
          </div>
          <span className="text-xs text-slate-500">Configured benchmark</span>
        </Card>

        <Card className="p-4 sm:p-5">
          <span className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-400">
            Created By
          </span>
          <div className="text-base sm:text-lg font-bold text-slate-900 mt-1 truncate">
            {assessment.createdBy?.firstName || 'Talento'} {assessment.createdBy?.lastName || 'Admin'}
          </div>
          <span className="text-xs text-slate-500">
            {new Date(assessment.createdAt).toLocaleDateString()}
          </span>
        </Card>
      </div>

      {/* Configured Interview Rounds */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Configured Interview Rounds</h2>
            <p className="text-xs text-slate-500">Individual timers, passing thresholds, and answer modes.</p>
          </div>
          <Badge variant="blue">{assessment.rounds?.length || 0} Rounds</Badge>
        </div>

        <div className="divide-y divide-slate-100">
          {assessment.rounds?.map((round: any) => (
            <div
              key={round.id}
              className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-[#0F392B] border border-emerald-200/80">
                    Round {round.roundOrder}
                  </span>
                  <span className="font-bold text-sm text-slate-900">{round.title}</span>
                  <span className="text-xs text-slate-400">({round.roundType})</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">{round.description}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600">
                  <span className="font-semibold text-slate-400">Answer Modes:</span>
                  {round.allowedAnswerModes?.map((m: string) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-700 border border-slate-200/70"
                    >
                      {m}
                    </span>
                  ))}
                  {round.mustPassToContinue && (
                    <span className="text-amber-700 font-semibold">• Must pass to advance</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 xs:grid-cols-4 sm:flex sm:items-center gap-2 sm:gap-3 text-xs font-mono shrink-0">
                <div className="text-center p-2 rounded-xl bg-slate-50 border border-slate-200/80 min-w-[70px]">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Timer</div>
                  <div className="font-bold text-slate-900 mt-0.5">{round.timerMinutes}m</div>
                </div>
                <div className="text-center p-2 rounded-xl bg-slate-50 border border-slate-200/80 min-w-[70px]">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Questions</div>
                  <div className="font-bold text-slate-900 mt-0.5">{round.questionCount}</div>
                </div>
                <div className="text-center p-2 rounded-xl bg-emerald-50/60 border border-emerald-200/80 min-w-[70px]">
                  <div className="text-[10px] text-emerald-700 uppercase font-semibold">Pass %</div>
                  <div className="font-bold text-[#0F392B] mt-0.5">{round.passingScore}%</div>
                </div>
                <div className="text-center p-2 rounded-xl bg-slate-50 border border-slate-200/80 min-w-[70px]">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Weight</div>
                  <div className="font-bold text-blue-700 mt-0.5">{round.weight}%</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Candidate Invitations List */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Dispatched Candidate Invitations</h2>
            <p className="text-xs text-slate-500">
              Unique access codes, expiration times, and candidate sitting status.
            </p>
          </div>
          <Button
            onClick={() => {
              setInviteSuccessData(null);
              setIsInviteOpen(true);
            }}
            size="sm"
            className="bg-[#0F392B] hover:bg-[#184E3D] text-white rounded-full shadow-xs self-start sm:self-auto"
          >
            <Send className="h-3.5 w-3.5 mr-1" /> Add Invitation
          </Button>
        </div>

        {!invitations || invitations.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 space-y-2">
            <Users className="h-6 w-6 mx-auto text-slate-400" />
            <p>No candidate invitations have been created for this assessment yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
            <table className="w-full text-left text-xs min-w-[620px]">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200/80 uppercase text-[10px] font-semibold">
                <tr>
                  <th className="p-3">Candidate</th>
                  <th className="p-3">Access Code</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Attempts Used</th>
                  <th className="p-3">Expires At</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(invitations || []).map((inv: any) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3">
                      <div className="font-bold text-slate-900">
                        {inv.candidateFirstName || inv.candidate?.firstName}{' '}
                        {inv.candidateLastName || inv.candidate?.lastName}
                      </div>
                      <div className="text-slate-500 text-[11px]">
                        {inv.candidateEmail || inv.candidate?.email}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="font-mono font-bold text-[#0F392B] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80 text-[11px]">
                        {inv.accessCode}
                      </span>
                    </td>
                    <td className="p-3">
                      <Badge
                        variant={
                          inv.status === AttemptStatus.COMPLETED
                            ? 'green'
                            : inv.status === AttemptStatus.IN_PROGRESS
                            ? 'blue'
                            : inv.status === AttemptStatus.REVOKED
                            ? 'red'
                            : inv.status === AttemptStatus.EXPIRED
                            ? 'slate'
                            : 'amber'
                        }
                      >
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="p-3 font-mono text-slate-700">
                      {inv.attemptsUsed} / {inv.maxAttempts}
                    </td>
                    <td className="p-3 text-slate-500">
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </td>
                    <td className="p-3 text-right">
                      {inv.status !== AttemptStatus.REVOKED && (
                        <button
                          onClick={() => handleRevoke(inv.id)}
                          className="text-rose-600 hover:text-rose-700 font-semibold text-[11px] cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Invitation Modal */}
      {isInviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200/90 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 text-slate-800 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">Generate Candidate Invitation</h3>
                <p className="text-xs text-slate-500">Dispatches unique invitation URL and access code.</p>
              </div>
              <button
                onClick={() => setIsInviteOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold p-1 rounded-lg"
              >
                ×
              </button>
            </div>

            {inviteSuccessData ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200/90 text-emerald-800 text-xs flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Invitation created successfully for {inviteSuccessData.candidateEmail}!</span>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                    Unique Candidate URL
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={inviteSuccessData.invitationUrl}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-mono focus:outline-none"
                    />
                    <Button
                      size="sm"
                      onClick={() => copyToClipboard(inviteSuccessData.invitationUrl, 'LINK')}
                      className="bg-[#0F392B] hover:bg-[#184E3D] text-white rounded-xl"
                    >
                      {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                    Candidate Access Code
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={inviteSuccessData.accessCode}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-[#0F392B] font-bold font-mono tracking-wider focus:outline-none"
                    />
                    <Button
                      size="sm"
                      onClick={() => copyToClipboard(inviteSuccessData.accessCode, 'CODE')}
                      className="bg-[#0F392B] hover:bg-[#184E3D] text-white rounded-xl"
                    >
                      {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <Button
                    onClick={() => setIsInviteOpen(false)}
                    className="bg-[#0F392B] hover:bg-[#184E3D] text-white rounded-full px-5"
                  >
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateInvitation} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="First Name"
                    required
                    placeholder="Candidate First Name"
                    value={inviteFirstName}
                    onChange={(e) => setInviteFirstName(e.target.value)}
                  />
                  <Input
                    label="Last Name"
                    required
                    placeholder="Candidate Last Name"
                    value={inviteLastName}
                    onChange={(e) => setInviteLastName(e.target.value)}
                  />
                </div>

                <Input
                  label="Candidate Email"
                  type="email"
                  required
                  placeholder="candidate@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />

                <Input
                  label="Candidate Phone (Optional)"
                  placeholder="+1 (555) 000-0000"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Expires in (Days)"
                    type="number"
                    min={1}
                    max={90}
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(parseInt(e.target.value, 10) || 7)}
                  />
                  <Input
                    label="Max Allowed Attempts"
                    type="number"
                    min={1}
                    max={5}
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(parseInt(e.target.value, 10) || 1)}
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsInviteOpen(false)}
                    className="rounded-full"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    isLoading={isInviting}
                    className="bg-[#0F392B] hover:bg-[#184E3D] text-white rounded-full px-5"
                  >
                    <Send className="h-3.5 w-3.5 mr-1.5" />
                    Generate Invitation
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
