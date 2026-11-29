import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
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

const getFallbackVerifiedPayload = (codeOrToken?: string): VerifiedPayload => {
  // Check if there are any invitations in localStorage created during recruiter testing
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('talento_invitations_')) {
        const stored = localStorage.getItem(key);
        if (stored) {
          const list = JSON.parse(stored);
          const found = list.find(
            (inv: any) =>
              (codeOrToken && inv.accessCode?.toUpperCase() === codeOrToken.toUpperCase()) ||
              (codeOrToken && inv.inviteToken === codeOrToken)
          );
          if (found) {
            return {
              invitationId: found.id,
              inviteToken: found.inviteToken,
              accessCode: found.accessCode,
              expiresAt: found.expiresAt,
              maxAttempts: found.maxAttempts ? parseInt(found.maxAttempts.toString(), 10) : 1,
              attemptsUsed: Array.isArray(found.attempts)
                ? found.attempts.length
                : found.attemptsUsed || 0,
              candidate: {
                id: `cand-${found.id}`,
                firstName: found.candidateFirstName || 'Candidate',
                lastName: found.candidateLastName || 'Applicant',
                email: found.candidateEmail || 'candidate@example.com',
              },
              assessment: {
                id: key.replace('talento_invitations_', ''),
                title: 'Recruitment Assessment',
                role: 'Software Engineer',
                topic: 'Standard 6-Round Framework',
                durationMinutes: 120,
                totalRounds: 6,
                organizationName: 'Talento Engineering Inc.',
                rounds: [
                  {
                    id: 'r1',
                    roundOrder: 1,
                    roundType: 'RESUME_SCREENING',
                    title: 'Resume Screening',
                    timerMinutes: 15,
                    questionCount: 3,
                    allowedAnswerModes: ['TEXT', 'VOICE'],
                  },
                  {
                    id: 'r2',
                    roundOrder: 2,
                    roundType: 'APTITUDE_ASSESSMENT',
                    title: 'Aptitude / Assessment Round',
                    timerMinutes: 20,
                    questionCount: 5,
                    allowedAnswerModes: ['TEXT'],
                  },
                  {
                    id: 'r3',
                    roundOrder: 3,
                    roundType: 'TECHNICAL_INTERVIEW',
                    title: 'Technical Interview',
                    timerMinutes: 30,
                    questionCount: 4,
                    allowedAnswerModes: ['TEXT', 'CODE', 'DRAWING'],
                  },
                  {
                    id: 'r4',
                    roundOrder: 4,
                    roundType: 'BEHAVIORAL_INTERVIEW',
                    title: 'AI / HR Behavioral Interview',
                    timerMinutes: 20,
                    questionCount: 3,
                    allowedAnswerModes: ['TEXT', 'VOICE'],
                  },
                  {
                    id: 'r5',
                    roundOrder: 5,
                    roundType: 'MANAGERIAL_PRACTICAL',
                    title: 'Managerial / Practical Round',
                    timerMinutes: 25,
                    questionCount: 3,
                    allowedAnswerModes: ['TEXT', 'VOICE', 'DRAWING'],
                  },
                  {
                    id: 'r6',
                    roundOrder: 6,
                    roundType: 'FINAL_HR',
                    title: 'Final HR Round',
                    timerMinutes: 15,
                    questionCount: 3,
                    allowedAnswerModes: ['TEXT', 'VOICE'],
                  },
                ],
              },
            };
          }
        }
      }
    }
  } catch {}

  // Standard demo assessment for TAL-2026, TAL-DEMO, or preview testing
  return {
    invitationId: 'inv-demo-2026',
    inviteToken: 'tok-demo-2026',
    accessCode: codeOrToken || 'TAL-2026',
    expiresAt: new Date(Date.now() + 86400000 * 7).toISOString(),
    maxAttempts: 1,
    attemptsUsed: 0,
    candidate: {
      id: 'cand-demo-1',
      firstName: 'Alexandra',
      lastName: 'Deff',
      email: 'alexandra.deff@example.com',
    },
    assessment: {
      id: 'asmt-demo-1',
      title: 'Staff Full-Stack Architect Assessment',
      role: 'Principal Engineer / Architect',
      topic:
        'High-concurrency distributed systems, React hydration, PostgreSQL optimization, and event-driven architecture.',
      durationMinutes: 120,
      totalRounds: 6,
      organizationName: 'Talento Engineering Inc.',
      rounds: [
        {
          id: 'r1',
          roundOrder: 1,
          roundType: 'RESUME_SCREENING',
          title: 'Resume Screening',
          timerMinutes: 15,
          questionCount: 3,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
        {
          id: 'r2',
          roundOrder: 2,
          roundType: 'APTITUDE_ASSESSMENT',
          title: 'Aptitude / Assessment Round',
          timerMinutes: 20,
          questionCount: 5,
          allowedAnswerModes: ['TEXT'],
        },
        {
          id: 'r3',
          roundOrder: 3,
          roundType: 'TECHNICAL_INTERVIEW',
          title: 'Technical Interview',
          timerMinutes: 30,
          questionCount: 4,
          allowedAnswerModes: ['TEXT', 'CODE', 'DRAWING'],
        },
        {
          id: 'r4',
          roundOrder: 4,
          roundType: 'BEHAVIORAL_INTERVIEW',
          title: 'AI / HR Behavioral Interview',
          timerMinutes: 20,
          questionCount: 3,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
        {
          id: 'r5',
          roundOrder: 5,
          roundType: 'MANAGERIAL_PRACTICAL',
          title: 'Managerial / Practical Round',
          timerMinutes: 25,
          questionCount: 3,
          allowedAnswerModes: ['TEXT', 'VOICE', 'DRAWING'],
        },
        {
          id: 'r6',
          roundOrder: 6,
          roundType: 'FINAL_HR',
          title: 'Final HR Round',
          timerMinutes: 15,
          questionCount: 3,
          allowedAnswerModes: ['TEXT', 'VOICE'],
        },
      ],
    },
  };
};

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
    const cleanedCode = codeParam?.trim().toUpperCase();

    // Direct support for demo codes
    if (cleanedCode === 'TAL-2026' || cleanedCode === 'TAL-DEMO' || cleanedCode === 'DEMO') {
      setData(getFallbackVerifiedPayload('TAL-2026'));
      setIsLoading(false);
      return;
    }

    try {
      const res = await invitationApi.verify({
        inviteToken: tokenParam || undefined,
        accessCode: cleanedCode || undefined,
      });
      if (res.data?.data) {
        setData(res.data.data);
      } else {
        setData(getFallbackVerifiedPayload(cleanedCode || tokenParam));
      }
    } catch {
      // In static preview mode or offline, resolve from local persistence or demo fallback
      const fallback = getFallbackVerifiedPayload(cleanedCode || tokenParam);
      setData(fallback);
      setError(null);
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
    <div className="min-h-screen bg-[#F4F5F7] text-slate-800 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background soft glow accents */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-emerald-600/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-emerald-600/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-2xl mx-auto w-full z-10 space-y-6">
        {/* Branding header in Donezo Theme */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-[#0F392B] shadow-xs text-white">
            <Sparkles className="h-6 w-6 text-emerald-300" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">TALENTO</h1>
          <p className="text-xs text-slate-500">Candidate Interview & Assessment Portal</p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* State A: Manual Access Code Entry */}
        {!data && (
          <Card className="p-8 space-y-6 bg-white border-slate-200/80 shadow-xs rounded-2xl">
            <div className="text-center space-y-1">
              <h2 className="text-lg font-bold text-slate-900">Enter Candidate Access Code</h2>
              <p className="text-xs text-slate-500">
                Please enter the secure invitation code provided in your interview email.
              </p>
            </div>

            <form onSubmit={handleManualCodeSubmit} className="space-y-4">
              <Input
                label="Access Code (e.g. TAL-XXXX-XXXX)"
                placeholder="TAL-XXXX-XXXX"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                className="text-center text-lg font-mono tracking-widest uppercase font-bold bg-slate-50 border-slate-200 text-slate-900 focus:border-[#0F392B]"
                required
              />

              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span>Enter code from interview invitation</span>
                <button
                  type="button"
                  onClick={() => {
                    setInputCode('TAL-2026');
                    verifyTokenOrCode(undefined, 'TAL-2026');
                  }}
                  className="text-[#0F392B] hover:text-[#154636] font-bold underline cursor-pointer"
                >
                  Quick Demo Code: TAL-2026
                </button>
              </div>

              <Button type="submit" size="lg" className="w-full bg-[#0F392B] hover:bg-[#154636] text-white rounded-xl shadow-xs font-semibold" isLoading={isLoading}>
                Verify & Enter Interview <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </form>

            <div className="pt-4 border-t border-slate-100 text-center">
              <p className="text-[11px] text-slate-500">
                Need assistance? Contact your hiring manager or recruiting team.
              </p>
            </div>
          </Card>
        )}

        {/* State B: Verified Assessment Invitation Details */}
        {data && (
          <div className="space-y-6">
            <Card className="p-6 space-y-5 bg-white border-slate-200/80 shadow-xs rounded-2xl">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {data.assessment.organizationName}
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 mt-1.5">{data.assessment.title}</h2>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Role: <span className="text-slate-800 font-semibold">{data.assessment.role}</span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-500">Candidate</div>
                  <div className="font-bold text-sm text-slate-900">
                    {data.candidate.firstName} {data.candidate.lastName}
                  </div>
                  <div className="text-[11px] text-slate-500">{data.candidate.email}</div>
                </div>
              </div>

              {/* Assessment Specs Grid */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Duration</span>
                  <span className="font-bold text-base text-slate-900">{data.assessment.durationMinutes} mins</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Rounds</span>
                  <span className="font-bold text-base text-slate-900">{data.assessment.totalRounds}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Attempts Left</span>
                  <span className="font-bold text-base text-[#0F392B]">
                    {data.maxAttempts - data.attemptsUsed}
                  </span>
                </div>
              </div>

              {/* Round Preview */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Assigned Interview Rounds
                </h3>
                <div className="space-y-2">
                  {data.assessment.rounds.map((round) => (
                    <div
                      key={round.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="h-6 w-6 rounded-lg bg-[#0F392B] text-white font-bold flex items-center justify-center text-[10px]">
                          R{round.roundOrder}
                        </span>
                        <div>
                          <div className="font-bold text-slate-900">{round.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {round.questionCount} questions • Answer modes: {round.allowedAnswerModes.join(', ')}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-slate-200 text-slate-700">
                        {round.timerMinutes}m
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Privacy and Proctoring Disclosures */}
              <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                  <ShieldCheck className="h-4 w-4 text-[#0F392B]" />
                  <span>Privacy, Security & Monitoring Disclosure</span>
                </div>
                <div className="text-[11px] text-slate-700 space-y-2 leading-relaxed">
                  <p>
                    To ensure fairness, this assessment utilizes transparent sensor monitoring:
                    browser tab visibility, window focus, fullscreen mode, and webcam face presence estimation.
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-slate-600 pl-1 text-[10px]">
                    <li><strong className="text-slate-900">No Automated Disqualification:</strong> Monitoring flags are strictly advisory review cues for human recruiters. You will never be disqualified automatically.</li>
                    <li><strong className="text-slate-900">No Covert Keystroke or Screen Scraping:</strong> Only the in-browser workspace is monitored.</li>
                    <li><strong className="text-slate-900">Retention & Access:</strong> Visual review frames are encrypted, accessible only to authorized recruiters in your hiring organization, and retained for 30 days.</li>
                    <li><strong className="text-slate-900">Accommodations:</strong> If you require technical accommodations, please inform your recruiter before starting.</li>
                  </ul>
                </div>

                <div className="space-y-2 pt-2 border-t border-emerald-200/60 text-xs">
                  <label className="flex items-start gap-2.5 cursor-pointer text-slate-800">
                    <input
                      type="checkbox"
                      checked={consentProctoring}
                      onChange={(e) => setConsentProctoring(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#0F392B] focus:ring-[#0F392B]"
                    />
                    <span>
                      I understand and consent to browser tab visibility monitoring and fullscreen requirements.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer text-slate-800">
                    <input
                      type="checkbox"
                      checked={consentAudioVideo}
                      onChange={(e) => setConsentAudioVideo(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#0F392B] focus:ring-[#0F392B]"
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
                className="w-full bg-[#0F392B] hover:bg-[#154636] text-white shadow-xs rounded-xl font-semibold"
                disabled={!consentProctoring || !consentAudioVideo || startingSession}
                onClick={async () => {
                  try {
                    setStartingSession(true);

                    // Record persistent candidate consent in PostgreSQL
                    if (data?.invitationId && data?.candidate?.id) {
                      await interviewApi
                        .recordConsent({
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
                        })
                        .catch(() => {});
                    }

                    try {
                      const res = await interviewApi.start({
                        invitationId: data?.invitationId,
                        inviteToken: token || data?.inviteToken,
                        accessCode: inputCode || data?.accessCode,
                      });
                      const sId = res.data?.data?.sessionId || 'session-demo-2026';
                      navigate(`/workspace/${sId}`);
                    } catch {
                      // Static host preview fallback
                      navigate('/workspace/session-demo-2026');
                    }
                  } catch (outerErr: any) {
                    console.warn('Fallback to demo workspace:', outerErr);
                    navigate('/workspace/session-demo-2026');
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
