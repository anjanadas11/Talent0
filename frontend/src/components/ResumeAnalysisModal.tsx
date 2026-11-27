import React from 'react';
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ShieldCheck,
  ShieldAlert,
  Briefcase,
  HelpCircle,
  X,
} from 'lucide-react';
import { Button } from './ui/Button';

interface ResumeAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: any;
}

export const ResumeAnalysisModal: React.FC<ResumeAnalysisModalProps> = ({
  isOpen,
  onClose,
  profile,
}) => {
  if (!isOpen || !profile) return null;

  const candidate = profile.candidateInfo || {};
  const skills = profile.skills || {};
  const gaps = profile.skillGaps || {};
  const questions = profile.verificationQuestions || [];
  const evidenceList = profile.evidenceList || [];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-blue-600/10 border border-blue-500/20 text-blue-400">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">
                {candidate.name || 'Candidate Resume Intelligence Profile'}
              </h2>
              <p className="text-xs text-slate-400">
                {candidate.email || 'No email'} {candidate.phone ? `• ${candidate.phone}` : ''} •{' '}
                <span className="text-blue-400 font-semibold">{profile.experienceYears || 3} Years Exp</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-300">
          {/* Security Alert if Prompt Injection was neutralized */}
          {profile.hasAdversarialInjectionAttempt ? (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-semibold text-rose-300">Adversarial Injection Detected & Neutralized</h4>
                <p className="text-slate-300 text-[11px] mt-0.5">
                  The uploaded resume attempted to deliver instructions to hijack the AI prompt. The adversarial markers were neutralized before processing.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="text-emerald-300 font-medium">
                Sanitized & Verified Resume: Untrusted data isolated in evaluation sandbox.
              </span>
            </div>
          )}

          {/* Skill Gap Analysis Box */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Layers className="h-4 w-4 text-purple-400" />
                <span>Job Requirement Alignment & Gap Analysis</span>
              </h3>
              {gaps.coveragePercentage !== undefined && (
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-300 font-bold border border-purple-500/20">
                  {gaps.coveragePercentage}% Match
                </span>
              )}
            </div>

            <p className="text-slate-400 text-xs">{gaps.gapSummary || 'Analysis complete.'}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-900/40 space-y-1.5">
                <span className="font-semibold text-emerald-400 text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Matching Core Competencies</span>
                </span>
                <div className="flex flex-wrap gap-1">
                  {(gaps.matchingSkills || []).length > 0 ? (
                    gaps.matchingSkills.map((s: string, idx: number) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 text-[11px]"
                      >
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 text-[11px]">No direct matches against requirements</span>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-900/40 space-y-1.5">
                <span className="font-semibold text-rose-400 text-xs flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Missing or Unverified Competencies</span>
                </span>
                <div className="flex flex-wrap gap-1">
                  {(gaps.missingSkills || []).length > 0 ? (
                    gaps.missingSkills.map((s: string, idx: number) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20 text-[11px]"
                      >
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-emerald-400 text-[11px]">Zero skill gaps detected</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Categorized Skills Breakdown */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-blue-400" />
              <span>Extracted & Categorized Skills</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Languages */}
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                <span className="text-slate-400 font-semibold text-[11px]">Languages</span>
                <div className="flex flex-wrap gap-1">
                  {(skills.programmingLanguages || []).map((s: string, idx: number) => (
                    <span key={idx} className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              {/* Frameworks */}
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                <span className="text-slate-400 font-semibold text-[11px]">Frameworks & Libraries</span>
                <div className="flex flex-wrap gap-1">
                  {(skills.frameworks || []).map((s: string, idx: number) => (
                    <span key={idx} className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              {/* Databases */}
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                <span className="text-slate-400 font-semibold text-[11px]">Databases & Storage</span>
                <div className="flex flex-wrap gap-1">
                  {(skills.databases || []).map((s: string, idx: number) => (
                    <span key={idx} className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Supporting Evidence Citations */}
          {evidenceList.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-white">Supporting Resume Evidence Quotes</h3>
              <div className="max-h-40 overflow-y-auto space-y-1.5 bg-slate-950 p-3 rounded-xl border border-slate-800">
                {evidenceList.slice(0, 8).map((ev: any, idx: number) => (
                  <div key={idx} className="text-[11px] border-b border-slate-850 pb-1.5 last:border-none">
                    <span className="font-semibold text-blue-400">{ev.skill}</span>{' '}
                    <span className="text-slate-400">({ev.sourceType}):</span>{' '}
                    <span className="italic text-slate-300">"{ev.evidenceQuote}"</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Generated Verification Questions */}
          {questions.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-amber-400" />
                <span>Verification Questions Targeting Claimed Experience</span>
              </h3>

              <div className="space-y-2">
                {questions.map((q: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-blue-400">{q.roundType}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                        Target: {q.skill}
                      </span>
                    </div>
                    <p className="text-slate-200 font-medium">{q.questionText}</p>
                    {q.expectedConcepts && (
                      <div className="flex flex-wrap gap-1 text-[10px] text-slate-400 pt-1">
                        <span className="font-medium text-slate-400">Key concepts:</span>
                        {q.expectedConcepts.map((c: string, cIdx: number) => (
                          <span key={cIdx} className="text-slate-300">
                            ✓ {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 flex justify-end bg-slate-950/40">
          <Button onClick={onClose} variant="secondary">
            Close Analysis
          </Button>
        </div>
      </div>
    </div>
  );
};
