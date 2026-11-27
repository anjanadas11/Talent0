import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Eye,
  Maximize2,
  UserX,
  Users,
  VideoOff,
  MicOff,
  Filter,
  X,
  ExternalLink,
} from 'lucide-react';
import { proctoringApi } from '../services/api';
import { ProctoringSummaryDto } from '@talento/shared';
import { Button } from './ui/Button';

interface ProctoringTimelineModalProps {
  attemptId: string;
  candidateName?: string;
  assessmentTitle?: string;
  onClose: () => void;
}

export const ProctoringTimelineModal: React.FC<ProctoringTimelineModalProps> = ({
  attemptId,
  candidateName,
  assessmentTitle,
  onClose,
}) => {
  const [summary, setSummary] = useState<ProctoringSummaryDto | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');
  const [selectedSnapshot, setSelectedSnapshot] = useState<string | null>(null);
  const [loadingSnapshotId, setLoadingSnapshotId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const handleViewSnapshot = async (incidentId: string) => {
    try {
      setLoadingSnapshotId(incidentId);
      const res = await proctoringApi.getEvidenceFrameBlob(incidentId);
      const blobUrl = URL.createObjectURL(res.data);
      setSelectedSnapshot(blobUrl);
    } catch (err) {
      console.error('Failed to load evidence frame:', err);
      alert('Could not retrieve evidence snapshot frame. Authorization check failed.');
    } finally {
      setLoadingSnapshotId(null);
    }
  };

  useEffect(() => {
    loadProctoringData();
  }, [attemptId]);

  const loadProctoringData = async () => {
    setLoading(true);
    try {
      const [summaryRes, timelineRes] = await Promise.all([
        proctoringApi.getAttemptSummary(attemptId),
        proctoringApi.getAttemptTimeline(attemptId),
      ]);
      setSummary(summaryRes.data.data);
      setEvents(timelineRes.data.data || []);
    } catch (err) {
      console.error('Failed to load proctoring data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleReviewIncident = async (incidentId: string) => {
    setReviewingId(incidentId);
    try {
      const notes = reviewNotes[incidentId] || 'Acknowledged by recruiter';
      await proctoringApi.reviewIncident(incidentId, {
        reviewed: true,
        reviewNotes: notes,
      });
      // Refresh timeline
      await loadProctoringData();
    } catch (err) {
      console.error('Failed to review incident:', err);
    } finally {
      setReviewingId(null);
    }
  };

  const filteredEvents = events.filter((ev) => {
    if (filterSeverity === 'ALL') return true;
    return ev.severity === filterSeverity;
  });

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'TAB_SWITCH':
      case 'WINDOW_BLUR':
        return <ExternalLink className="h-4 w-4 text-blue-400" />;
      case 'FULLSCREEN_EXIT':
        return <Maximize2 className="h-4 w-4 text-amber-400" />;
      case 'FACE_NOT_DETECTED':
        return <UserX className="h-4 w-4 text-rose-400" />;
      case 'MULTIPLE_FACES':
        return <Users className="h-4 w-4 text-purple-400" />;
      case 'LOOKING_AWAY':
        return <Eye className="h-4 w-4 text-amber-400" />;
      case 'WEBCAM_DISCONNECTED':
        return <VideoOff className="h-4 w-4 text-rose-400" />;
      case 'MIC_DISCONNECTED':
        return <MicOff className="h-4 w-4 text-amber-400" />;
      default:
        return <ShieldAlert className="h-4 w-4 text-slate-400" />;
    }
  };

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'HIGH':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">HIGH</span>;
      case 'MEDIUM':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">MEDIUM</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-700 text-slate-300 border border-slate-600">LOW</span>;
    }
  };

  const getTrustBadge = (status?: string, score: number = 100) => {
    if (status === 'VERIFIED') {
      return (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <div>
            <div className="text-xs font-bold leading-none">{score}/100 • VERIFIED</div>
            <div className="text-[10px] text-emerald-400/80">High Session Integrity</div>
          </div>
        </div>
      );
    }
    if (status === 'SUSPICIOUS') {
      return (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300">
          <ShieldAlert className="h-5 w-5 text-amber-400" />
          <div>
            <div className="text-xs font-bold leading-none">{score}/100 • SUSPICIOUS</div>
            <div className="text-[10px] text-amber-400/80">Recruiter Review Advised</div>
          </div>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300">
        <ShieldAlert className="h-5 w-5 text-rose-400" />
        <div>
          <div className="text-xs font-bold leading-none">{score}/100 • FLAGGED</div>
          <div className="text-[10px] text-rose-400/80">Significant Irregularities</div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-blue-400" />
              <h2 className="text-lg font-bold text-white">Proctoring & Integrity Audit</h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {candidateName ? `${candidateName} • ` : ''}
              {assessmentTitle || 'Candidate Assessment Session'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-20 text-center space-y-2">
              <div className="animate-spin h-8 w-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto" />
              <p className="text-xs text-slate-400">Loading proctoring audit data...</p>
            </div>
          ) : (
            <>
              {/* Summary Metrics Card */}
              {summary && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-slate-400 font-medium">Integrity Score</div>
                      <div className="text-2xl font-black text-white mt-0.5">{summary.integrityScore}</div>
                    </div>
                    {getTrustBadge(summary.trustStatus, summary.integrityScore)}
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="text-[11px] text-slate-400 font-medium">Total Incidents</div>
                    <div className="text-2xl font-black text-white mt-0.5">{summary.totalIncidents}</div>
                    <div className="text-[10px] text-slate-500 mt-1">Review flags recorded</div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="text-[11px] text-slate-400 font-medium">Severity Distribution</div>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs font-bold text-rose-400">{summary.severityCounts.HIGH} High</span>
                      <span className="text-xs text-slate-600">•</span>
                      <span className="text-xs font-bold text-amber-400">{summary.severityCounts.MEDIUM} Med</span>
                      <span className="text-xs text-slate-600">•</span>
                      <span className="text-xs font-bold text-slate-400">{summary.severityCounts.LOW} Low</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="text-[11px] text-slate-400 font-medium">Review Recommendation</div>
                    <div className="mt-1">
                      {summary.needsReview ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          <ShieldAlert className="h-3.5 w-3.5" /> Human Review Advised
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Clean Session
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Event Type Breakdown Chips */}
              {summary && summary.totalIncidents > 0 && (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-950/40 border border-slate-800/80">
                  <span className="text-[11px] text-slate-400 font-medium mr-2">Observed Patterns:</span>
                  {Object.entries(summary.eventTypeCounts).map(([type, count]) => {
                    if (count === 0) return null;
                    return (
                      <span
                        key={type}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-800 text-slate-200 border border-slate-700"
                      >
                        {getEventIcon(type)}
                        <span className="font-medium">{type.replace(/_/g, ' ')}</span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-700 text-[10px] font-bold text-white">{count}</span>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Timeline Header & Filter */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-slate-400" />
                  <h3 className="text-sm font-bold text-white">Chronological Incident Timeline</h3>
                  <span className="text-xs text-slate-500">({filteredEvents.length} items)</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <span className="text-xs text-slate-400 mr-1">Filter:</span>
                  {['ALL', 'HIGH', 'MEDIUM', 'LOW'].map((sev) => (
                    <button
                      key={sev}
                      onClick={() => setFilterSeverity(sev)}
                      className={`text-xs px-2.5 py-1 rounded-lg font-medium transition-colors ${
                        filterSeverity === sev
                          ? 'bg-blue-600 text-white font-bold'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>

              {/* Incident List */}
              {filteredEvents.length === 0 ? (
                <div className="py-12 text-center rounded-xl border border-dashed border-slate-800 text-slate-400 text-xs">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto mb-2 opacity-80" />
                  No incidents recorded in this category. Candidate maintained full compliance.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-4 rounded-xl bg-slate-950/50 border border-slate-800/80 hover:border-slate-700 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-slate-800 border border-slate-700 shrink-0 mt-0.5">
                          {getEventIcon(ev.eventType)}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-white">{ev.eventType.replace(/_/g, ' ')}</span>
                            {getSeverityBadge(ev.severity)}
                            {ev.reviewed && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                REVIEWED
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-300">
                            {ev.metadata?.detail || 'Incident detected by automated proctoring monitor.'}
                          </p>
                          <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-0.5">
                            <span>{new Date(ev.timestamp).toLocaleTimeString()}</span>
                            {ev.durationMs > 0 && <span>• Duration: {(ev.durationMs / 1000).toFixed(1)}s</span>}
                            {ev.reviewedBy && (
                              <span className="text-slate-400">
                                • Reviewed by: {ev.reviewedBy.firstName} {ev.reviewedBy.lastName}
                              </span>
                            )}
                          </div>
                          {ev.reviewNotes && (
                            <p className="text-xs text-slate-400 italic mt-1 border-l-2 border-blue-500/50 pl-2">
                              Notes: {ev.reviewNotes}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Actions: View Snapshot & Recruiter Acknowledge */}
                      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                        {ev.evidenceSnapshotUrl && (
                          <Button
                            variant="secondary"
                            size="sm"
                            isLoading={loadingSnapshotId === ev.id}
                            onClick={() => handleViewSnapshot(ev.id)}
                            className="text-xs"
                          >
                            <Eye className="h-3.5 w-3.5 mr-1" /> View Frame
                          </Button>
                        )}

                        {!ev.reviewed ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="Add review note..."
                              value={reviewNotes[ev.id] || ''}
                              onChange={(e) =>
                                setReviewNotes({ ...reviewNotes, [ev.id]: e.target.value })
                              }
                              className="text-xs bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 w-36"
                            />
                            <Button
                              size="sm"
                              isLoading={reviewingId === ev.id}
                              onClick={() => handleReviewIncident(ev.id)}
                              className="text-xs"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Acknowledge
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="h-4 w-4" /> Acknowledged
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs text-slate-400">
          <span>Proctoring incidents serve as audit flags for human recruiters, strictly without automated disqualification.</span>
          <Button variant="secondary" onClick={onClose}>
            Close Audit
          </Button>
        </div>
      </div>

      {/* Snapshot Review Modal */}
      {selectedSnapshot && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/90">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-4 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Eye className="h-4 w-4 text-blue-400" />
                Visual Evidence Frame
              </h3>
              <button
                onClick={() => setSelectedSnapshot(null)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-800 bg-black aspect-video flex items-center justify-center">
              <img
                src={selectedSnapshot}
                alt="Proctoring Evidence Frame"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setSelectedSnapshot(null)}>
                Close Preview
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
