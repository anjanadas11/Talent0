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
          <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1 font-semibold">
            <CheckCircle2 className="w-3 h-3 text-emerald-700" /> Passed
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge className="bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1 font-semibold">
            <XCircle className="w-3 h-3" /> Threshold Not Met
          </Badge>
        );
      case 'UNDER_REVIEW':
        return (
          <Badge className="bg-purple-50 text-purple-800 border border-purple-200 flex items-center gap-1 font-semibold">
            <Clock className="w-3 h-3 text-purple-700" /> Under Review
          </Badge>
        );
      case 'IN_PROGRESS':
        return (
          <Badge className="bg-amber-50 text-amber-800 border border-amber-200 animate-pulse flex items-center gap-1 font-semibold">
            <PlayCircle className="w-3 h-3 text-amber-700" /> Active Session
          </Badge>
        );
      case 'AVAILABLE':
        return (
          <Badge className="bg-emerald-100/80 text-[#0F392B] border border-emerald-200 flex items-center gap-1 font-bold">
            <Sparkles className="w-3 h-3 text-[#0F392B]" /> Ready to Start
          </Badge>
        );
      case 'WAIVED':
        return (
          <Badge className="bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1">
            Waived
          </Badge>
        );
      case 'EXPIRED':
        return (
          <Badge className="bg-orange-50 text-orange-700 border border-orange-200 flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" /> Expired
          </Badge>
        );
      case 'LOCKED':
      default:
        return (
          <Badge className="bg-slate-100 text-slate-500 border border-slate-200 flex items-center gap-1">
            <Lock className="w-3 h-3 text-slate-400" /> Locked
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
    <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xl">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0F392B]" /> Standardized Six-Round Progression
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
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
              className={`relative rounded-xl p-4 border transition-all ${
                isCurrent
                  ? 'bg-emerald-50/80 border-emerald-500 ring-1 ring-emerald-500/30 shadow-xs'
                  : isAvailable
                  ? 'bg-white border-slate-300 hover:border-slate-400 shadow-xs'
                  : isLocked
                  ? 'bg-slate-50 border-slate-200/60 opacity-60'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <span className="text-[11px] font-mono text-[#0F392B] bg-emerald-100/60 px-2 py-0.5 rounded-full font-bold border border-emerald-200">
                  Round {round.roundOrder}
                </span>
                {getStatusBadge(round.status)}
              </div>

              <h4 className="text-sm font-semibold text-slate-900 line-clamp-1 mb-0.5">
                {round.title}
              </h4>
              <p className="text-[11px] text-[#0F392B] mb-2 font-medium">
                {getRoundTypeLabel(round.roundType)}
              </p>

              <div className="space-y-1 text-xs text-slate-600 mb-3">
                <div className="flex items-center justify-between">
                  <span>Duration:</span>
                  <span className="text-slate-800 font-mono font-medium">{round.timerMinutes} mins</span>
                </div>
                {round.passingScore !== undefined && round.passingScore !== null && (
                  <div className="flex items-center justify-between">
                    <span>Passing Score:</span>
                    <span className="text-slate-800 font-mono font-medium">{round.passingScore}/100</span>
                  </div>
                )}
                {round.score !== undefined && round.score !== null && (
                  <div className="flex items-center justify-between font-medium">
                    <span>Your Score:</span>
                    <span
                      className={`font-mono font-bold ${
                        round.score >= (round.passingScore || 70) ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {round.score}/100
                    </span>
                  </div>
                )}
              </div>

              {round.feedback && (
                <p className="text-[11px] text-slate-600 bg-slate-100 p-2 rounded-lg border border-slate-200 mb-3 italic">
                  "{round.feedback}"
                </p>
              )}

              {isAvailable && onSelectRound && canStartRound && (
                <Button
                  size="sm"
                  onClick={() => onSelectRound(round.roundId)}
                  className="w-full bg-[#0F392B] hover:bg-[#154636] text-white text-xs py-1.5 flex items-center justify-center gap-1.5 rounded-xl shadow-xs font-semibold"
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
