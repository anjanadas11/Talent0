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
  AlertCircle,
  Loader2,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { AssessmentStatus, AttemptStatus } from '@talento/shared';

export const AssessmentDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  const [assessment, setAssessment] = useState<any>(null);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    setError(null);
    try {
      const [resAssessment, resInvitations] = await Promise.all([
        assessmentApi.getById(id),
        invitationApi.listForAssessment(id),
      ]);
      setAssessment(resAssessment.data?.data || null);
      setInvitations(Array.isArray(resInvitations.data?.data) ? resInvitations.data.data : []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load assessment';
      setError(msg);
      setInvitations([]);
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
    } catch (err: unknown) {
      const anyErr = err as { response?: { data?: { error?: string } } };
      alert(anyErr.response?.data?.error || 'Failed to publish assessment');
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!id) return;
    try {
      await assessmentApi.updateStatus(id, newStatus);
      fetchAssessmentData();
    } catch (err: unknown) {
      const anyErr = err as { response?: { data?: { error?: string } } };
      alert(anyErr.response?.data?.error || 'Failed to update status');
    }
  };

  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setIsInviting(true);
    setError(null);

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
    } catch (err: unknown) {
      const anyErr = err as { response?: { data?: { error?: string } } };
      setError(anyErr.response?.data?.error || 'Failed to create candidate invitation.');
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
    } catch (err: unknown) {
      const anyErr = err as { response?: { data?: { error?: string } } };
      alert(anyErr.response?.data?.error || 'Failed to revoke invitation');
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
        <p className="text-sm text-slate-400">Loading assessment details from PostgreSQL...</p>
      </div>
    );
  }

  if (error && !assessment) {
    return (
      <Card className="p-8 text-center text-red-400 max-w-lg mx-auto">
        <AlertCircle className="h-8 w-8 mx-auto mb-2" />
        <p>{error}</p>
        <Link to="/admin/assessments">
          <Button variant="outline" size="sm" className="mt-4">
            Back to Assessments
          </Button>
        </Link>
      </Card>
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
