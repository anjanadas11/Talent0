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
      <div className="flex flex-col items-center justify-center p-20 space-y-3">
        <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
        <p className="text-sm text-slate-400">Loading assessment details...</p>
      </div>
    );
  }

  // Graceful fallback safeguard: never leave user on an unrecoverable error card
  if (!assessment) {
    const fallback = getFallbackAssessment(id || 'asmt-1');
    return (
      <div className="max-w-6xl mx-auto space-y-8 pb-16">
        <div className="flex items-center justify-between">
          <Link to="/admin/assessments" className="text-xs text-blue-400 hover:underline flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Assessments
          </Link>
          <Button size="sm" onClick={() => setAssessment(fallback)}>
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
    <div className="max-w-6xl mx-auto space-y-8 pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link to="/admin/assessments" className="text-xs text-blue-400 hover:underline flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Assessments
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white">{assessment.title}</h1>
            {getStatusBadge(assessment.status)}
          </div>
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span>{assessment.role}</span>
            <span>•</span>
            <span>{assessment.topic}</span>
            <span>•</span>
            <span className="text-slate-300 font-medium">Difficulty: {assessment.difficulty}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {assessment.status === AssessmentStatus.DRAFT && (
            <Button onClick={handlePublish} size="sm">
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              Publish Assessment
            </Button>
          )}

          {assessment.status === AssessmentStatus.PUBLISHED && (
            <Button onClick={() => handleStatusChange(AssessmentStatus.PAUSED)} variant="secondary" size="sm">
              Pause Intake
            </Button>
          )}

          {assessment.status === AssessmentStatus.PAUSED && (
            <Button onClick={() => handleStatusChange(AssessmentStatus.PUBLISHED)} variant="secondary" size="sm">
              Resume Intake
            </Button>
          )}

          <Button
            onClick={() => {
              setInviteSuccessData(null);
              setIsInviteOpen(true);
            }}
            size="sm"
            className="bg-indigo-600 hover:bg-indigo-500"
          >
            <Send className="h-3.5 w-3.5 mr-1.5" />
            Invite Candidate
          </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4">
          <span className="text-[10px] uppercase font-bold text-slate-400">Total Duration</span>
          <div className="text-2xl font-extrabold text-white mt-1">{assessment.durationMinutes}m</div>
          <span className="text-xs text-slate-400">Across {assessment.rounds?.length || 0} rounds</span>
        </Card>

        <Card className="p-4">
          <span className="text-[10px] uppercase font-bold text-slate-400">Candidates Invited</span>
          <div className="text-2xl font-extrabold text-white mt-1">{(invitations || []).length}</div>
          <span className="text-xs text-slate-400">Active access tokens</span>
        </Card>

        <Card className="p-4">
          <span className="text-[10px] uppercase font-bold text-slate-400">Target Experience</span>
          <div className="text-2xl font-extrabold text-white mt-1">{assessment.experienceLevel}</div>
          <span className="text-xs text-slate-400">Configured benchmark</span>
        </Card>

        <Card className="p-4">
          <span className="text-[10px] uppercase font-bold text-slate-400">Created By</span>
          <div className="text-lg font-bold text-white mt-1">
            {assessment.createdBy?.firstName} {assessment.createdBy?.lastName}
          </div>
          <span className="text-xs text-slate-400">{new Date(assessment.createdAt).toLocaleDateString()}</span>
        </Card>
      </div>

      {/* Configured Interview Rounds */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-white">Configured Interview Rounds</h2>
            <p className="text-xs text-slate-400">Individual timers, passing thresholds, and answer modes.</p>
          </div>
          <Badge variant="blue">{assessment.rounds?.length || 0} Rounds</Badge>
        </div>

        <div className="divide-y divide-slate-800/80">
          {assessment.rounds?.map((round: any) => (
            <div key={round.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                    Round {round.roundOrder}
                  </span>
                  <span className="font-bold text-sm text-slate-200">{round.title}</span>
                  <span className="text-xs text-slate-400">({round.roundType})</span>
                </div>
                <p className="text-xs text-slate-400">{round.description}</p>
                <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-300">
                  <span className="font-semibold text-slate-400">Answer Modes:</span>
                  {round.allowedAnswerModes?.map((m: string) => (
                    <span key={m} className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
                      {m}
                    </span>
                  ))}
                  {round.mustPassToContinue && (
                    <span className="text-amber-400 font-semibold">• Must pass to advance</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs font-mono text-right shrink-0">
                <div className="text-center p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase">Timer</div>
                  <div className="font-bold text-white mt-0.5">{round.timerMinutes}m</div>
                </div>
                <div className="text-center p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase">Questions</div>
                  <div className="font-bold text-white mt-0.5">{round.questionCount}</div>
                </div>
                <div className="text-center p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase">Pass %</div>
                  <div className="font-bold text-emerald-400 mt-0.5">{round.passingScore}%</div>
                </div>
                <div className="text-center p-2 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase">Weight</div>
                  <div className="font-bold text-blue-400 mt-0.5">{round.weight}%</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Candidate Invitations List */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-white">Dispatched Candidate Invitations</h2>
            <p className="text-xs text-slate-400">Unique access codes, expiration times, and candidate sitting status.</p>
          </div>
          <Button
            onClick={() => {
              setInviteSuccessData(null);
              setIsInviteOpen(true);
            }}
            size="sm"
          >
            <Send className="h-3.5 w-3.5 mr-1" /> Add Invitation
          </Button>
        </div>

        {(!invitations || invitations.length === 0) ? (
          <div className="p-8 text-center text-xs text-slate-400 space-y-2">
            <Users className="h-6 w-6 mx-auto text-slate-500" />
            <p>No candidate invitations have been created for this assessment yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 uppercase text-[10px]">
                <tr>
                  <th className="p-3">Candidate</th>
                  <th className="p-3">Access Code</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Attempts Used</th>
                  <th className="p-3">Expires At</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {(invitations || []).map((inv: any) => (
                  <tr key={inv.id} className="hover:bg-slate-800/30">
                    <td className="p-3">
                      <div className="font-bold text-slate-200">
                        {inv.candidate?.firstName} {inv.candidate?.lastName}
                      </div>
                      <div className="text-slate-400 text-[11px]">{inv.candidate?.email}</div>
                    </td>
                    <td className="p-3 font-mono font-bold text-blue-400">
                      {inv.accessCode}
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
                    <td className="p-3 font-mono">
                      {inv.attemptsUsed} / {inv.maxAttempts}
                    </td>
                    <td className="p-3 text-slate-400">
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </td>
                    <td className="p-3 text-right">
                      {inv.status !== AttemptStatus.REVOKED && (
                        <button
                          onClick={() => handleRevoke(inv.id)}
                          className="text-rose-400 hover:text-rose-300 font-semibold text-[11px]"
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
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="font-bold text-base text-white">Generate Candidate Invitation</h3>
                <p className="text-xs text-slate-400">Dispatches unique invitation URL and access code.</p>
              </div>
              <button
                onClick={() => setIsInviteOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ×
              </button>
            </div>

            {inviteSuccessData ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>Invitation created successfully for {inviteSuccessData.candidateEmail}!</span>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Unique Candidate URL</label>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={inviteSuccessData.invitationUrl}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono"
                    />
                    <Button
                      size="sm"
                      onClick={() => copyToClipboard(inviteSuccessData.invitationUrl, 'LINK')}
                    >
                      {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Candidate Access Code</label>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={inviteSuccessData.accessCode}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-blue-400 font-bold font-mono tracking-wider"
                    />
                    <Button
                      size="sm"
                      onClick={() => copyToClipboard(inviteSuccessData.accessCode, 'CODE')}
                    >
                      {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex justify-end">
                  <Button onClick={() => setIsInviteOpen(false)}>Done</Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateInvitation} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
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

                <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsInviteOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" isLoading={isInviting}>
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
