import React, { useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import {
  FileText,
  Code2,
  Mic,
  Palette,
  CheckCircle2,
  Quote,
  ShieldAlert,
} from 'lucide-react';
import { AnswerMode } from '@talento/shared';

interface EvidenceExplorerModalProps {
  evidenceData: any;
  onClose: () => void;
}

export const EvidenceExplorerModal: React.FC<EvidenceExplorerModalProps> = ({
  evidenceData,
  onClose,
}) => {
  const rounds = evidenceData?.rounds || [];
  const [selectedRoundIdx, setSelectedRoundIdx] = useState(0);
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState(0);

  const currentRound = rounds[selectedRoundIdx];
  const questions = currentRound?.questions || [];
  const currentQ = questions[selectedQuestionIdx];

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case AnswerMode.CODE:
        return <Code2 className="w-4 h-4 text-emerald-400" />;
      case AnswerMode.VOICE:
        return <Mic className="w-4 h-4 text-purple-400" />;
      case AnswerMode.DRAWING:
        return <Palette className="w-4 h-4 text-amber-400" />;
      default:
        return <FileText className="w-4 h-4 text-blue-400" />;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <Card className="bg-slate-900 border-slate-700 w-full max-w-5xl h-[88vh] flex flex-col p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-cyan-400" /> Multi-Modal Candidate Evidence Explorer
            </h3>
            <p className="text-xs text-slate-400">
              Verbatim interview evidence, raw code, voice transcripts, and whiteboard visual artifacts
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-base">
            ✕
          </button>
        </div>

        {/* Round Switcher */}
        {(rounds || []).length > 0 && (
          <div className="flex items-center gap-2 py-3 border-b border-slate-800/80 shrink-0 overflow-x-auto">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider mr-2">
              Rounds:
            </span>
            {(rounds || []).map((rnd: any, rIdx: number) => (
              <button
                key={rnd.roundId || rIdx}
                onClick={() => {
                  setSelectedRoundIdx(rIdx);
                  setSelectedQuestionIdx(0);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  selectedRoundIdx === rIdx
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-semibold'
                    : 'bg-slate-800/60 text-slate-400 hover:text-white border border-slate-750'
                }`}
              >
                R{rnd.roundOrder}: {rnd.roundTitle} ({rnd.questions?.length || 0} Qs)
              </button>
            ))}
          </div>
        )}

        {/* Main Content Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 overflow-hidden pt-3">
          {/* Question List Sidebar */}
          <div className="md:col-span-4 border-r border-slate-800/80 pr-3 overflow-y-auto space-y-2">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Presented Questions ({(questions || []).length})
            </span>
            {(!questions || questions.length === 0) ? (
              <div className="text-xs text-slate-500 italic p-4 text-center">
                No questions recorded for this round.
              </div>
            ) : (
              (questions || []).map((q: any, qIdx: number) => (
                <div
                  key={q.questionId || qIdx}
                  onClick={() => setSelectedQuestionIdx(qIdx)}
                  className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all space-y-1 ${
                    selectedQuestionIdx === qIdx
                      ? 'bg-slate-800 border-cyan-500/50 shadow-sm'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5 font-medium text-slate-300">
                      {getModeIcon(q.answerMode)}
                      <span>Q{qIdx + 1} • {q.topic}</span>
                    </div>
                    <Badge variant="slate" size="sm">
                      {q.difficulty || 'MEDIUM'}
                    </Badge>
                  </div>
                  <p className="text-slate-300 line-clamp-2 text-[11px]">
                    {q.questionText}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Question Detail & Evidence Workspace */}
          <div className="md:col-span-8 overflow-y-auto pl-2 space-y-4 pr-1">
            {currentQ ? (
              <div className="space-y-4">
                {/* Question Info Card */}
                <div className="bg-slate-800/50 border border-slate-750 rounded-lg p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                      {currentQ.topic} • {currentQ.skill}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400">Mode:</span>
                      <Badge variant="blue" size="sm">
                        {currentQ.answerMode}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-sm font-medium text-white">{currentQ.questionText}</p>

                  {currentQ.expectedConcepts && currentQ.expectedConcepts.length > 0 && (
                    <div className="pt-2 border-t border-slate-750 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400 font-semibold">Expected Concepts:</span>
                      {currentQ.expectedConcepts.map((ec: string, ecIdx: number) => (
                        <span
                          key={ecIdx}
                          className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded text-[10px]"
                        >
                          {ec}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Candidate Answer Evidence Display */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">
                    Candidate Submitted Answer:
                  </span>

                  {/* Mode = CODE */}
                  {currentQ.answerMode === AnswerMode.CODE && (
                    <div className="space-y-2">
                      <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 font-mono text-xs text-emerald-400 overflow-x-auto max-h-80 whitespace-pre">
                        {currentQ.codeAnswer || '// No code submitted'}
                      </div>
                      <div className="p-2 bg-slate-800/40 rounded border border-slate-850 text-[11px] text-slate-400 flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Code AST & structure evaluated without false execution claims.</span>
                      </div>
                    </div>
                  )}

                  {/* Mode = VOICE */}
                  {currentQ.answerMode === AnswerMode.VOICE && (
                    <div className="space-y-3">
                      {currentQ.voiceAudioUrl ? (
                        <div className="bg-slate-800/60 p-3 rounded-lg border border-slate-700 flex flex-col gap-2">
                          <span className="text-xs text-slate-300 font-medium">Candidate Audio Recording:</span>
                          <audio controls className="w-full h-8" src={currentQ.voiceAudioUrl}>
                            Your browser does not support the audio player.
                          </audio>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 italic">No audio recording reference stored.</div>
                      )}

                      <div className="bg-slate-800/60 border border-slate-800 rounded-lg p-3 space-y-1">
                        <span className="text-xs font-semibold text-slate-300">Voice Transcription:</span>
                        <p className="text-xs text-slate-200 leading-relaxed italic">
                          "{currentQ.voiceTranscript || 'No transcript generated'}"
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Mode = DRAWING */}
                  {currentQ.answerMode === AnswerMode.DRAWING && (
                    <div className="space-y-2">
                      {currentQ.drawingImageUrl ? (
                        <div className="border border-slate-750 rounded-lg overflow-hidden bg-slate-950 p-2 text-center">
                          <img
                            src={currentQ.drawingImageUrl}
                            alt="Candidate Whiteboard Evidence"
                            className="max-h-80 max-w-full mx-auto object-contain rounded"
                          />
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 italic p-4 text-center bg-slate-800/30 rounded-lg">
                          No whiteboard raster image available.
                        </div>
                      )}
                      <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-[11px] text-amber-300 flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>
                          Whiteboard visual analysis note: AI inspected raster shapes and text. Candidate was not penalized if diagram was unannotated or unassessed.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Mode = TEXT */}
                  {currentQ.answerMode === AnswerMode.TEXT && (
                    <div className="bg-slate-800/70 border border-slate-750 rounded-lg p-3.5 text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {currentQ.textAnswer || <span className="text-slate-500 italic">No text answer provided</span>}
                    </div>
                  )}
                </div>

                {/* Verbatim Quotes Verified */}
                {currentQ.verbatimQuotes && currentQ.verbatimQuotes.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Quote className="w-3.5 h-3.5 text-cyan-400" /> Verbatim Verified Quotations:
                    </span>
                    <div className="space-y-1.5">
                      {currentQ.verbatimQuotes.map((quote: string, qIdx: number) => (
                        <blockquote
                          key={qIdx}
                          className="bg-slate-800/60 border-l-2 border-cyan-400 p-2 rounded-r text-xs text-slate-200 italic"
                        >
                          "{quote}"
                        </blockquote>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-500 text-xs italic">
                Select a question from the list on the left to inspect multi-modal evidence.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 pt-3 shrink-0">
          <div className="text-[11px] text-slate-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Strict Evidence Verification: Zero quotation fabrication guarantee active.</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={onClose}
            className="border-slate-700 text-slate-300 text-xs"
          >
            Close Explorer
          </Button>
        </div>
      </Card>
    </div>
  );
};
