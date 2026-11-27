import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { invitationApi, interviewApi } from '../../services/api';
import {
  Sparkles,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';

interface VerifiedPayload {
  invitationId: string;
  inviteToken: string;
  accessCode: string;
  expiresAt: string;
  maxAttempts: number;
  attemptsUsed: number;
  candidate: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  assessment: {
    id: string;
    title: string;
    role: string;
    topic: string;
    durationMinutes: number;
    totalRounds: number;
    organizationName: string;
    rounds: Array<{
      id: string;
      roundOrder: number;
      roundType: string;
      title: string;
      description?: string;
      timerMinutes: number;
      questionCount: number;
      allowedAnswerModes: string[];
    }>;
  };
}

export const CandidateInvitationGate: React.FC = () => {
  const { token } = useParams<{ token?: string }>();
  const navigate = useNavigate();
  const [startingSession, setStartingSession] = useState(false);

  const [inputCode, setInputCode] = useState('');
  const [data, setData] = useState<VerifiedPayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Consent toggles
  const [consentProctoring, setConsentProctoring] = useState(false);
  const [consentAudioVideo, setConsentAudioVideo] = useState(false);

  const verifyTokenOrCode = async (tokenParam?: string, codeParam?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await invitationApi.verify({
        inviteToken: tokenParam || undefined,
        accessCode: codeParam || undefined,
      });
      setData(res.data.data);
    } catch (err: unknown) {
      const anyErr = err as { response?: { data?: { error?: string } } };
      setError(anyErr.response?.data?.error || 'Invalid or expired invitation token/code.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      verifyTokenOrCode(token, undefined);
    }
  }, [token]);

  const handleManualCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCode.trim()) return;
    verifyTokenOrCode(undefined, inputCode.trim());
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background glow accents */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-2xl mx-auto w-full z-10 space-y-6">
        {/* Branding header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center h-12 w-12 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 shadow-xl shadow-blue-500/25">
            <Sparkles className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">TALENTO</h1>
          <p className="text-xs text-slate-400">Candidate Interview & Assessment Portal</p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* State A: Manual Access Code Entry */}
        {!data && (
          <Card className="p-8 space-y-6 bg-slate-900/90 border-slate-800">
            <div className="text-center space-y-1">
              <h2 className="text-lg font-bold text-white">Enter Candidate Access Code</h2>
              <p className="text-xs text-slate-400">
                Please enter the secure 8-character invitation code provided in your interview email.
              </p>
            </div>

            <form onSubmit={handleManualCodeSubmit} className="space-y-4">
              <Input
                label="Access Code (e.g. TAL-XXXX-XXXX)"
                placeholder="TAL-2026"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                className="text-center text-lg font-mono tracking-widest uppercase font-bold"
                required
              />

              <Button type="submit" size="lg" className="w-full" isLoading={isLoading}>
                Verify & Enter Interview <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </form>

            <div className="pt-4 border-t border-slate-800/80 text-center">
              <p className="text-[11px] text-slate-400">
                Need assistance? Contact your hiring manager or recruiting team.
              </p>
            </div>
          </Card>
        )}

        {/* State B: Verified Assessment Invitation Details */}
        {data && (
          <div className="space-y-6">
            <Card className="p-6 space-y-5 bg-slate-900/90 border-slate-800">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
                <div>
                  <Badge variant="blue">{data.assessment.organizationName}</Badge>
                  <h2 className="text-xl font-bold text-white mt-1.5">{data.assessment.title}</h2>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Role: <span className="text-slate-200 font-semibold">{data.assessment.role}</span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-400">Candidate</div>
                  <div className="font-bold text-sm text-slate-200">
                    {data.candidate.firstName} {data.candidate.lastName}
                  </div>
                  <div className="text-[11px] text-slate-400">{data.candidate.email}</div>
                </div>
              </div>

              {/* Assessment Specs Grid */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Duration</span>
                  <span className="font-bold text-base text-white">{data.assessment.durationMinutes} mins</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Rounds</span>
                  <span className="font-bold text-base text-white">{data.assessment.totalRounds}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Attempts Left</span>
                  <span className="font-bold text-base text-emerald-400">
                    {data.maxAttempts - data.attemptsUsed}
                  </span>
                </div>
              </div>

              {/* Round Preview */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Assigned Interview Rounds
                </h3>
                <div className="space-y-2">
                  {data.assessment.rounds.map((round) => (
                    <div
                      key={round.id}
                      className="p-3 rounded-lg bg-slate-950/50 border border-slate-800 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="h-6 w-6 rounded bg-blue-600/20 text-blue-400 font-bold flex items-center justify-center text-[10px]">
                          R{round.roundOrder}
                        </span>
                        <div>
                          <div className="font-bold text-slate-200">{round.title}</div>
                          <div className="text-[11px] text-slate-400">
                            {round.questionCount} questions • Answer modes: {round.allowedAnswerModes.join(', ')}
                          </div>
                        </div>
                      </div>
                      <Badge variant="slate">{round.timerMinutes}m</Badge>
                    </div>
                  ))}
                </div>
              </div>

              {/* Privacy and Proctoring Disclosures */}
              <div className="p-4 rounded-xl bg-blue-950/20 border border-blue-900/30 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-300">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Privacy, Security & Monitoring Disclosure</span>
                </div>
                <div className="text-[11px] text-slate-300 space-y-2 leading-relaxed">
                  <p>
                    To ensure fairness, this assessment utilizes transparent sensor monitoring:
                    browser tab visibility, window focus, fullscreen mode, and webcam face presence estimation.
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-slate-400 pl-1 text-[10px]">
                    <li><strong className="text-slate-300">No Automated Disqualification:</strong> Monitoring flags are strictly advisory review cues for human recruiters. You will never be disqualified automatically.</li>
                    <li><strong className="text-slate-300">No Covert Keystroke or Screen Scraping:</strong> Only the in-browser workspace is monitored.</li>
                    <li><strong className="text-slate-300">Retention & Access:</strong> Visual review frames are encrypted, accessible only to authorized recruiters in your hiring organization, and retained for 30 days.</li>
                    <li><strong className="text-slate-300">Accommodations:</strong> If you require technical accommodations, please inform your recruiter before starting.</li>
                  </ul>
                </div>

                <div className="space-y-2 pt-2 border-t border-blue-900/30 text-xs">
                  <label className="flex items-start gap-2.5 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={consentProctoring}
                      onChange={(e) => setConsentProctoring(e.target.checked)}
                      className="mt-0.5 rounded bg-slate-900 border-slate-700 text-blue-600"
                    />
                    <span>
                      I understand and consent to browser tab visibility monitoring and fullscreen requirements.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={consentAudioVideo}
                      onChange={(e) => setConsentAudioVideo(e.target.checked)}
                      className="mt-0.5 rounded bg-slate-900 border-slate-700 text-blue-600"
                    />
                    <span>
                      I authorize camera and microphone usage for voice answers and presence verification.
                    </span>
                  </label>
                </div>
              </div>

              {/* Action */}
              <Button
                size="lg"
                className="w-full bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20"
                disabled={!consentProctoring || !consentAudioVideo || startingSession}
                onClick={async () => {
                  try {
                    setStartingSession(true);

                    // Record persistent candidate consent in PostgreSQL
                    if (data?.invitationId && data?.candidate?.id) {
                      await interviewApi.recordConsent({
                        candidateId: data.candidate.id,
                        invitationId: data.invitationId,
                        policyVersion: '2026.1',
                        categoriesDisclosed: [
                          'CAMERA_PRESENCE',
                          'AUDIO_RECORDING',
                          'FULLSCREEN_LOCK',
                          'FOCUS_LOSS',
                          'WINDOW_BLUR',
                        ],
                      });
                    }

                    const res = await interviewApi.start({
                      invitationId: data?.invitationId,
                      inviteToken: token || data?.inviteToken,
                      accessCode: inputCode || data?.accessCode,
                    });
                    const sId = res.data.data.sessionId;
                    navigate(`/workspace/${sId}`);
                  } catch (err: any) {
                    alert(`Could not start session: ${err?.response?.data?.error || err?.message}`);
                  } finally {
                    setStartingSession(false);
                  }
                }}
              >
                {startingSession ? 'Entering Studio Workspace...' : 'Proceed to Interview Workspace'}
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};
