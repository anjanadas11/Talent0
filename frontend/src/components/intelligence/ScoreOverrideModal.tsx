import React, { useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Edit3, AlertCircle } from 'lucide-react';
import { CompetencyScoreItem } from './CompetencyMatrix';

interface ScoreOverrideModalProps {
  item: CompetencyScoreItem;
  onClose: () => void;
  onSubmit: (scoreId: string, newScore: number, justification: string) => Promise<void>;
}

export const ScoreOverrideModal: React.FC<ScoreOverrideModalProps> = ({
  item,
  onClose,
  onSubmit,
}) => {
  const [newScore, setNewScore] = useState<number>(item.score);
  const [justification, setJustification] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (newScore < 0 || newScore > (item.maxScore || 100)) {
      setError(`Score must be between 0 and ${item.maxScore || 100}.`);
      return;
    }

    if (!justification || justification.trim().length < 10) {
      setError('A mandatory human justification is required (minimum 10 characters).');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onSubmit(item.id!, newScore, justification.trim());
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Failed to override competency score');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <Card className="bg-slate-900 border-slate-700 w-full max-w-md p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Edit3 className="w-5 h-5 text-cyan-400" /> Override Competency Score
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-sm">
            ✕
          </button>
        </div>

        <div className="bg-slate-800/60 p-3 rounded-lg border border-slate-800 text-xs space-y-1">
          <div className="flex justify-between text-slate-300">
            <span>Competency:</span>
            <span className="font-semibold text-white">{item.competencyName}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Category:</span>
            <span className="text-cyan-400 font-mono">{item.category}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Current AI Score:</span>
            <span className="font-semibold text-white">{item.score}/{item.maxScore || 100}</span>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Adjusted Score (0 - {item.maxScore || 100}) *
            </label>
            <input
              type="number"
              min="0"
              max={item.maxScore || 100}
              value={newScore}
              onChange={(e) => setNewScore(Number(e.target.value))}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Mandatory Recruiter Justification *
            </label>
            <textarea
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="State the evidence-backed reason for adjusting this score. An immutable snapshot of the previous profile will be preserved in version history..."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1">
              <span>Required for audit trail</span>
              <span className={justification.trim().length >= 10 ? 'text-emerald-400' : 'text-slate-500'}>
                {justification.trim().length} chars (min 10)
              </span>
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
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
              {isSubmitting ? 'Saving...' : 'Save & Recalculate'}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};
