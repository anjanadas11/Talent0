import React, { useState, useEffect } from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  Maximize2,
  AlertTriangle,
  Eye,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface CandidateProctoringOverlayProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  isMonitoring: boolean;
  status: {
    faceDetected: boolean;
    isLookingAway: boolean;
    multipleFaces: boolean;
    isFullscreen: boolean;
    isFocused: boolean;
    webcamActive: boolean;
    micActive: boolean;
  };
  warning: {
    message: string;
    severity: string;
    timestamp: number;
  } | null;
  onRequestFullscreen: () => void;
}

export const CandidateProctoringOverlay: React.FC<CandidateProctoringOverlayProps> = ({
  videoRef,
  isMonitoring,
  status,
  warning,
  onRequestFullscreen,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const [activeWarning, setActiveWarning] = useState<string | null>(null);

  // Auto-dismiss warning after 6 seconds
  useEffect(() => {
    if (warning) {
      setActiveWarning(warning.message);
      const timer = setTimeout(() => {
        setActiveWarning(null);
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [warning]);

  // Compute status outline style based on vision state
  let borderStyle = 'border-emerald-500/50 shadow-emerald-500/10';
  let statusText = 'Camera & Gaze Centered';
  let statusBadgeBg = 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';

  if (!status.faceDetected) {
    borderStyle = 'border-rose-500/80 shadow-rose-500/20 animate-pulse';
    statusText = 'Face Not Detected';
    statusBadgeBg = 'bg-rose-500/20 text-rose-300 border-rose-500/30';
  } else if (status.multipleFaces) {
    borderStyle = 'border-amber-500/80 shadow-amber-500/20 animate-pulse';
    statusText = 'Multiple People Detected';
    statusBadgeBg = 'bg-amber-500/20 text-amber-300 border-amber-500/30';
  } else if (status.isLookingAway) {
    borderStyle = 'border-amber-500/70 shadow-amber-500/10';
    statusText = 'Looking Away';
    statusBadgeBg = 'bg-amber-500/20 text-amber-300 border-amber-500/30';
  }

  return (
    <>
      {/* Floating Gentle Warning Alert Banner */}
      {activeWarning && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 max-w-lg w-full px-4 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="bg-slate-900/95 border border-amber-500/50 shadow-2xl shadow-amber-500/20 rounded-xl p-4 flex items-start gap-3 backdrop-blur-md">
            <div className="h-8 w-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0 text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div className="flex-1 text-xs">
              <p className="font-semibold text-amber-300">Proctoring Notice</p>
              <p className="text-slate-300 mt-0.5 leading-relaxed">{activeWarning}</p>
            </div>
            <button
              onClick={() => setActiveWarning(null)}
              className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800"
            >
              Acknowledge
            </button>
          </div>
        </div>
      )}

      {/* Floating Fullscreen Re-entry Prompt if candidate exits fullscreen */}
      {!status.isFullscreen && (
        <div className="fixed bottom-6 left-6 z-50 animate-bounce">
          <button
            onClick={onRequestFullscreen}
            className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl shadow-blue-500/25 border border-blue-400/30 transition-all"
          >
            <Maximize2 className="h-4 w-4" />
            Re-enter Fullscreen Mode
          </button>
        </div>
      )}

      {/* Floating Picture-in-Picture Webcam Monitor Widget */}
      <div className="fixed bottom-6 right-6 z-40 w-64 bg-slate-900/90 backdrop-blur-md rounded-2xl border border-slate-800 shadow-2xl overflow-hidden transition-all duration-200">
        {/* Header Bar */}
        <div className="px-3.5 py-2.5 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span className="text-[11px] font-bold text-slate-200 tracking-wide uppercase">AI Proctor</span>
            {isMonitoring && (
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            )}
          </div>
          <button
            onClick={() => setIsMinimized(!isMinimized)}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
            title={isMinimized ? 'Expand Monitor' : 'Minimize Monitor'}
          >
            {isMinimized ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Video Frame and Vision Indicators */}
        {!isMinimized && (
          <div className="p-3 space-y-2.5">
            <div className={`relative aspect-video rounded-xl overflow-hidden bg-black border-2 transition-all ${borderStyle}`}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transform -scale-x-100"
              />

              {/* Status overlay badge */}
              <div className="absolute top-2 left-2 right-2 flex justify-between items-center pointer-events-none">
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border backdrop-blur-sm ${statusBadgeBg}`}>
                  {statusText}
                </span>
                <Eye className="h-3.5 w-3.5 text-slate-400 drop-shadow" />
              </div>

              {!status.webcamActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-400 gap-1">
                  <CameraOff className="h-6 w-6 text-rose-400" />
                  <span className="text-[10px]">Webcam Paused / Inactive</span>
                </div>
              )}
            </div>

            {/* Hardware & Environment Status Pills */}
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-950/60 border border-slate-800 text-slate-300">
                <Camera className={`h-3 w-3 ${status.webcamActive ? 'text-emerald-400' : 'text-rose-400'}`} />
                <span className="truncate">{status.webcamActive ? 'Camera Active' : 'Camera Off'}</span>
              </div>

              <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-950/60 border border-slate-800 text-slate-300">
                <Mic className={`h-3 w-3 ${status.micActive ? 'text-emerald-400' : 'text-rose-400'}`} />
                <span className="truncate">{status.micActive ? 'Mic Active' : 'Mic Off'}</span>
              </div>

              <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-950/60 border border-slate-800 text-slate-300">
                <Maximize2 className={`h-3 w-3 ${status.isFullscreen ? 'text-emerald-400' : 'text-amber-400'}`} />
                <span className="truncate">{status.isFullscreen ? 'Fullscreen' : 'Windowed'}</span>
              </div>

              <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-950/60 border border-slate-800 text-slate-300">
                <span className={`h-2 w-2 rounded-full ${status.isFocused ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span className="truncate">{status.isFocused ? 'Focused' : 'Unfocused'}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
