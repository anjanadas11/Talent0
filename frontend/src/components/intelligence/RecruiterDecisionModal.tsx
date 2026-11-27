import React, { useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { UserCheck, Shield, AlertCircle, Clock, History } from 'lucide-react';
import { RecruiterDecision } from '@talento/shared';

interface RecruiterDecisionModalProps {
  attemptId: string;
  candidateName: string;
  currentScore: number;
  aiRecommendation?: string;
  existingDecisions?: any[];
  onClose: () => void;
  onSubmit: (decision: string, justification: string) => Promise<void>;
}

export const RecruiterDecisionModal: React.FC<RecruiterDecisionModalProps> = ({
  candidateName,
  currentScore,
  aiRecommendation = 'HOLD',
  existingDecisions = [],
  onClose,
  onSubmit,
}) => {
  const [selectedDecision, setSelectedDecision] = useState<string>(aiRecommendation);
  const [justification, setJustification] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!justification || justification.trim().length < 10) {
      setError('A mandatory human justification is required (minimum 10 characters).');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onSubmit(selectedDecision, justification.trim());
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Failed to record recruiter decision');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getDecisionBadge = (decision: string) => {
    switch (decision) {
      case 'HIRE':
        return <Badge variant="green">HIRE</Badge>;
      case 'ADVANCE':
        return <Badge variant="blue">ADVANCE</Badge>;
      case 'HOLD':
        return <Badge variant="amber">HOLD</Badge>;
      case 'REJECT':
        return <Badge variant="red">REJECT</Badge>;
      default:
        return <Badge variant="slate">{decision}</Badge>;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <Card className="bg-slate-900 border-slate-700 w-full max-w-xl p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-cyan-400" /> Human Recruiter Hiring Decision
            </h3>
            <p className="text-xs text-slate-400">
              Candidate: <span className="text-white font-medium">{candidateName}</span> • Overall Score: <span className="text-cyan-400 font-semibold">{currentScore}/100</span>
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-sm">
            ✕
          </button>
        </div>

        {/* AI Recommendation Baseline Notice */}
        <div className="bg-slate-800/70 border border-slate-700/80 rounded-lg p-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-400" />
            <span className="text-slate-300">
              AI Algorithmic Baseline Recommendation:
            </span>
          </div>
          <div className="flex items-center gap-2">
            {getDecisionBadge(aiRecommendation)}
            <span className="text-[10px] text-slate-400 font-mono">(Advisory Only)</span>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2">
              Final Decision * (Human Controlled)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: RecruiterDecision.HIRE, label: 'HIRE', color: 'border-emerald-500/50 hover:bg-emerald-500/10 text-emerald-300', active: 'bg-emerald-500/20 border-emerald-500 text-emerald-200' },
                { key: RecruiterDecision.ADVANCE, label: 'ADVANCE', color: 'border-blue-500/50 hover:bg-blue-500/10 text-blue-300', active: 'bg-blue-500/20 border-blue-500 text-blue-200' },
                { key: RecruiterDecision.HOLD, label: 'HOLD', color: 'border-amber-500/50 hover:bg-amber-500/10 text-amber-300', active: 'bg-amber-500/20 border-amber-500 text-amber-200' },
                { key: RecruiterDecision.REJECT, label: 'REJECT', color: 'border-rose-500/50 hover:bg-rose-500/10 text-rose-300', active: 'bg-rose-500/20 border-rose-500 text-rose-200' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedDecision(opt.key)}
                  className={`p-2.5 rounded-lg border text-xs font-bold transition-all text-center ${
                    selectedDecision === opt.key ? opt.active : `${opt.color} bg-slate-800/40`
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Mandatory Human Justification *
            </label>
            <textarea
              rows={4}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="State your substantive professional reasoning for this hiring decision. AI assessments are strictly advisory and do not automatically accept or disqualify candidates..."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1">
              <span>Must be at least 10 characters.</span>
              <span className={justification.trim().length >= 10 ? 'text-emerald-400' : 'text-slate-500'}>
                {justification.trim().length} chars
              </span>
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Immutable Decision Version History */}
          {existingDecisions.length > 0 && (
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-cyan-400" /> Decision Version History ({existingDecisions.length}):
              </span>
              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {existingDecisions.map((dec: any) => (
                  <div
                    key={dec.id}
                    className="p-2 bg-slate-800/50 border border-slate-800 rounded text-[11px] text-slate-300 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">v{dec.version} • {dec.decision}</span>
                      <span className="text-slate-400 text-[10px] flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {new Date(dec.decidedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-400 italic">"{dec.justification}"</p>
                    <span className="text-[10px] text-cyan-400 font-mono">By: {dec.recruiterName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
              className="border-slate-700 text-slate-300 text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={isSubmitting || justification.trim().length < 10}
              className="bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-xs"
            >
              {isSubmitting ? 'Recording...' : 'Confirm & Log Decision'}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};
