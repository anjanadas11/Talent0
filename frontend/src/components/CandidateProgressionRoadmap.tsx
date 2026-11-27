import React from 'react';
import {
  CheckCircle2,
  Lock,
  PlayCircle,
  Clock,
  XCircle,
  ShieldAlert,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

export interface RoundProgressionItem {
  id: string;
  roundId: string;
  roundOrder: number;
  title: string;
  roundType: string;
  timerMinutes: number;
  status: 'LOCKED' | 'AVAILABLE' | 'IN_PROGRESS' | 'SUBMITTED' | 'UNDER_REVIEW' | 'PASSED' | 'FAILED' | 'WAIVED' | 'EXPIRED';
  score?: number | null;
  passingScore?: number | null;
  mustPassToContinue: boolean;
  isMandatory: boolean;
  requiresManualReview: boolean;
  feedback?: string | null;
}

interface Props {
  rounds: RoundProgressionItem[];
  currentRoundOrder: number;
  onSelectRound?: (roundId: string) => void;
  canStartRound?: boolean;
}

export const CandidateProgressionRoadmap: React.FC<Props> = ({
  rounds,
  currentRoundOrder,
  onSelectRound,
  canStartRound = true,
}) => {
  const getStatusBadge = (status: RoundProgressionItem['status']) => {
    switch (status) {
      case 'PASSED':
        return (
          <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Passed
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge className="bg-red-500/20 text-red-400 border border-red-500/30 flex items-center gap-1">
            <XCircle className="w-3 h-3" /> Threshold Not Met
          </Badge>
        );
      case 'UNDER_REVIEW':
        return (
          <Badge className="bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Under Review
          </Badge>
        );
      case 'IN_PROGRESS':
        return (
          <Badge className="bg-amber-500/20 text-amber-400 border border-amber-500/30 animate-pulse flex items-center gap-1">
            <PlayCircle className="w-3 h-3" /> Active Session
          </Badge>
        );
      case 'AVAILABLE':
        return (
          <Badge className="bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Ready to Start
          </Badge>
        );
      case 'WAIVED':
        return (
          <Badge className="bg-slate-500/20 text-slate-400 border border-slate-500/30 flex items-center gap-1">
            Waived
          </Badge>
        );
      case 'EXPIRED':
        return (
          <Badge className="bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" /> Expired
          </Badge>
        );
      case 'LOCKED':
      default:
        return (
          <Badge className="bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-1">
            <Lock className="w-3 h-3" /> Locked
          </Badge>
        );
    }
  };

  const getRoundTypeLabel = (roundType: string) => {
    switch (roundType) {
      case 'RESUME_SCREENING':
        return 'Resume Screening';
      case 'APTITUDE_ASSESSMENT':
        return 'Aptitude & Logic';
      case 'TECHNICAL_INTERVIEW':
        return 'Technical Interview';
      case 'BEHAVIORAL_INTERVIEW':
        return 'Behavioral Interview';
      case 'MANAGERIAL_PRACTICAL':
        return 'Managerial & Scenarios';
      case 'FINAL_HR':
        return 'Final HR Discussion';
      default:
        return roundType.replace(/_/g, ' ');
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" /> Standardized Six-Round Progression
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Complete each mandatory interview round sequentially to unlock subsequent stages.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {rounds.map((round) => {
          const isCurrent = round.roundOrder === currentRoundOrder;
          const isAvailable = round.status === 'AVAILABLE';
          const isLocked = round.status === 'LOCKED';

          return (
            <div
              key={round.id || round.roundId}
              className={`relative rounded-lg p-4 border transition-all ${
                isCurrent
                  ? 'bg-slate-800/80 border-cyan-500/50 ring-1 ring-cyan-500/30 shadow-lg shadow-cyan-500/10'
                  : isAvailable
                  ? 'bg-slate-800/40 border-blue-500/40 hover:border-blue-400'
                  : isLocked
                  ? 'bg-slate-900/50 border-slate-800/60 opacity-60'
                  : 'bg-slate-800/30 border-slate-750'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <span className="text-[11px] font-mono text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/50">
                  Round {round.roundOrder}
                </span>
                {getStatusBadge(round.status)}
              </div>

              <h4 className="text-sm font-medium text-slate-200 line-clamp-1 mb-0.5">
                {round.title}
              </h4>
              <p className="text-[11px] text-cyan-400/80 mb-2 font-mono">
                {getRoundTypeLabel(round.roundType)}
              </p>

              <div className="space-y-1 text-xs text-slate-400 mb-3">
                <div className="flex items-center justify-between">
                  <span>Duration:</span>
                  <span className="text-slate-300 font-mono">{round.timerMinutes} mins</span>
                </div>
                {round.passingScore !== undefined && round.passingScore !== null && (
                  <div className="flex items-center justify-between">
                    <span>Passing Score:</span>
                    <span className="text-slate-300 font-mono">{round.passingScore}/100</span>
                  </div>
                )}
                {round.score !== undefined && round.score !== null && (
                  <div className="flex items-center justify-between font-medium">
                    <span>Your Score:</span>
                    <span
                      className={`font-mono ${
                        round.score >= (round.passingScore || 70) ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {round.score}/100
                    </span>
                  </div>
                )}
              </div>

              {round.feedback && (
                <p className="text-[11px] text-slate-400 bg-slate-950/40 p-2 rounded border border-slate-800 mb-3 italic">
                  "{round.feedback}"
                </p>
              )}

              {isAvailable && onSelectRound && canStartRound && (
                <Button
                  size="sm"
                  onClick={() => onSelectRound(round.roundId)}
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs py-1.5 flex items-center justify-center gap-1.5 shadow-md shadow-blue-600/20"
                >
                  Start Round <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
