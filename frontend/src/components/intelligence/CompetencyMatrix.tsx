import React, { useState } from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { CheckCircle2, AlertTriangle, Quote, Edit3 } from 'lucide-react';

export interface CompetencyScoreItem {
  id?: string;
  competencyName: string;
  category: string;
  score: number;
  maxScore: number;
  performanceLevel: string;
  verbatimQuotes?: string[];
  missingConcepts?: string[];
  rationale?: string;
  isSufficientEvidence: boolean;
  confidenceLevel?: string;
  limitations?: string;
  isOverridden?: boolean;
}

interface CompetencyMatrixProps {
  competencies: CompetencyScoreItem[];
  onOverrideScore?: (item: CompetencyScoreItem) => void;
}

export const CompetencyMatrix: React.FC<CompetencyMatrixProps> = ({
  competencies,
  onOverrideScore,
}) => {
  const [selectedQuotes, setSelectedQuotes] = useState<{
    name: string;
    quotes: string[];
    rationale?: string;
  } | null>(null);

  const getPerformanceBadge = (level: string) => {
    switch (level?.toUpperCase()) {
      case 'EXEMPLARY':
        return <Badge variant="green" size="sm">Exemplary</Badge>;
      case 'PROFICIENT':
        return <Badge variant="blue" size="sm">Proficient</Badge>;
      case 'DEVELOPING':
        return <Badge variant="amber" size="sm">Developing</Badge>;
      case 'LIMITED':
        return <Badge variant="red" size="sm">Limited</Badge>;
      default:
        return <Badge variant="slate" size="sm">{level || 'Evaluated'}</Badge>;
    }
  };

  const getCategoryColor = (cat: string) => {
    switch (cat?.toUpperCase()) {
      case 'TECHNICAL':
        return 'text-blue-400 bg-blue-500/10 border-blue-500/20';
      case 'COMMUNICATION':
        return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
      case 'PROBLEM_SOLVING':
        return 'text-purple-400 bg-purple-500/10 border-purple-500/20';
      case 'BEHAVIORAL':
        return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
      case 'MANAGERIAL':
        return 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20';
      default:
        return 'text-slate-400 bg-slate-800 border-slate-700';
    }
  };

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider text-[11px] bg-slate-900/60">
              <th className="py-3 px-4 font-semibold">Competency</th>
              <th className="py-3 px-3 font-semibold">Category</th>
              <th className="py-3 px-3 font-semibold">Score</th>
              <th className="py-3 px-3 font-semibold">Performance</th>
              <th className="py-3 px-3 font-semibold">Evidence Status</th>
              <th className="py-3 px-3 font-semibold">Missing Concepts</th>
              <th className="py-3 px-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {(!competencies || competencies.length === 0) ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500 italic">
                  No evaluated competencies recorded for this candidate attempt.
                </td>
              </tr>
            ) : (
              (competencies || []).map((comp, idx) => {
                const percentage = Math.round((comp.score / (comp.maxScore || 100)) * 100);
                return (
                  <tr key={comp.id || idx} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-medium text-white">
                      <div className="flex items-center gap-2">
                        <span>{comp.competencyName}</span>
                        {comp.isOverridden && (
                          <span className="text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1.5 py-0.5 rounded font-mono">
                            Overridden
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium border ${getCategoryColor(
                          comp.category
                        )}`}
                      >
                        {comp.category?.replace('_', ' ') || 'GENERAL'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white min-w-[2.5rem]">
                          {comp.score}/{comp.maxScore || 100}
                        </span>
                        <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              percentage >= 75
                                ? 'bg-emerald-500'
                                : percentage >= 50
                                ? 'bg-blue-500'
                                : percentage >= 35
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">{getPerformanceBadge(comp.performanceLevel)}</td>
                    <td className="py-3 px-3">
                      {comp.isSufficientEvidence ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Sufficient
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-400">
                          <AlertTriangle className="w-3.5 h-3.5" /> Insufficient
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[200px]">
                      {comp.missingConcepts && comp.missingConcepts.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {comp.missingConcepts.slice(0, 2).map((m, mIdx) => (
                            <span
                              key={mIdx}
                              className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded truncate max-w-[140px]"
                              title={m}
                            >
                              {m}
                            </span>
                          ))}
                          {comp.missingConcepts.length > 2 && (
                            <span className="text-[10px] text-slate-500">
                              +{comp.missingConcepts.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500 italic text-[11px]">None detected</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {comp.verbatimQuotes && comp.verbatimQuotes.length > 0 && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setSelectedQuotes({
                                name: comp.competencyName,
                                quotes: comp.verbatimQuotes || [],
                                rationale: comp.rationale,
                              })
                            }
                            className="text-cyan-400 hover:text-cyan-300 text-[11px] px-2 py-1"
                            title="View candidate quotes"
                          >
                            <Quote className="w-3 h-3 mr-1" /> Quotes ({comp.verbatimQuotes.length})
                          </Button>
                        )}
                        {onOverrideScore && comp.id && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onOverrideScore(comp)}
                            className="border-slate-700 text-slate-300 hover:text-white text-[11px] px-2 py-1"
                            title="Recruiter Score Override"
                          >
                            <Edit3 className="w-3 h-3 mr-1 text-cyan-400" /> Override
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Verbatim Quotes Modal */}
      {selectedQuotes && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="bg-slate-900 border-slate-700 w-full max-w-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Quote className="w-4 h-4 text-cyan-400" /> Verbatim Quotes: {selectedQuotes.name}
              </h3>
              <button
                onClick={() => setSelectedQuotes(null)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {selectedQuotes.rationale && (
              <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-800 text-xs text-slate-300 space-y-1">
                <span className="font-semibold text-slate-200 block">AI Evaluation Rationale:</span>
                <p className="leading-relaxed">{selectedQuotes.rationale}</p>
              </div>
            )}

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Verified Candidate Evidence (Zero Fabrication Guarantee):
              </span>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {selectedQuotes.quotes.map((q, qIdx) => (
                  <blockquote
                    key={qIdx}
                    className="bg-slate-800/80 border-l-2 border-cyan-500 p-2.5 rounded-r text-xs text-slate-200 italic"
                  >
                    "{q}"
                  </blockquote>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelectedQuotes(null)}
                className="border-slate-700 text-slate-300 text-xs"
              >
                Close
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
