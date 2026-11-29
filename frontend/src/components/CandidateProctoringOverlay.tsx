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
  Volume2,
  Users,
  UserX,
  UserCheck,
} from 'lucide-react';

interface CandidateProctoringOverlayProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  stream?: MediaStream | null;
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
  strikesCount?: number;
  onRequestFullscreen: () => void;
}

export const CandidateProctoringOverlay: React.FC<CandidateProctoringOverlayProps> = ({
  videoRef,
  stream,
  isMonitoring,
  status,
  warning,
  strikesCount = 0,
  onRequestFullscreen,
}) => {
  // Can be minimized/expanded via pill header; default to open so candidate can verify alignment
  const [isMinimized, setIsMinimized] = useState(false);
  const [activeWarning, setActiveWarning] = useState<{
    message: string;
    severity: string;
    timestamp: number;
  } | null>(null);

  // Auto-dismiss warning after 7 seconds if not acknowledged
  useEffect(() => {
    if (warning) {
      setActiveWarning(warning);
      const timer = setTimeout(() => {
        setActiveWarning(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [warning]);

  // Ensure camera stream is persistently bound and auto-plays inline on iOS Safari & mobile devices
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.muted = true;
      if (stream && video.srcObject !== stream) {
        video.srcObject = stream;
      }
      if (video.srcObject && video.paused) {
        video.play().catch(() => {});
      }
    }
  }, [videoRef, stream, status.webcamActive]);

  // Check if browser/device actually supports HTML Fullscreen (iPhone Safari does not)
  const isFullscreenSupported =
    typeof document !== 'undefined' &&
    Boolean(
      document.fullscreenEnabled ||
        (document as any).webkitFullscreenEnabled ||
        document.documentElement.requestFullscreen ||
        (document.documentElement as any).webkitRequestFullscreen
    ) &&
    !/iPhone|iPod/i.test(typeof navigator !== 'undefined' ? navigator.userAgent : '');

  // Compute status outline style and badge based on vision state
  let borderStyle = 'border-emerald-600 shadow-emerald-500/10';
  let statusText = '1 Candidate Centered';
  let statusBadgeBg = 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold';

  if (!status.webcamActive) {
    borderStyle = 'border-slate-300 shadow-none';
    statusText = 'Camera Connecting...';
    statusBadgeBg = 'bg-slate-100 text-slate-700 border-slate-300 font-semibold';
  } else if (!status.faceDetected) {
    borderStyle = 'border-rose-500 shadow-rose-500/30 animate-pulse';
    statusText = 'Face Not Detected';
    statusBadgeBg = 'bg-rose-50 text-rose-800 border-rose-200 font-semibold';
  } else if (status.multipleFaces) {
    borderStyle = 'border-rose-500 shadow-rose-500/30 animate-pulse';
    statusText = 'Multiple People';
    statusBadgeBg = 'bg-rose-50 text-rose-800 border-rose-200 font-semibold';
  } else if (status.isLookingAway) {
    borderStyle = 'border-amber-500 shadow-amber-500/20 animate-pulse';
    statusText = 'Looking Away';
    statusBadgeBg = 'bg-amber-50 text-amber-800 border-amber-200 font-semibold';
  }

  const isHighSeverity = activeWarning?.severity === 'HIGH' || activeWarning?.severity === 'CRITICAL';

  return (
    <>
      {/* High-Visibility Floating Warning Modal / Banner */}
      {activeWarning && (
        <div className="fixed top-3 sm:top-14 left-1/2 -translate-x-1/2 z-50 max-w-lg w-[calc(100%-20px)] sm:w-full px-1 sm:px-4 animate-in fade-in slide-in-from-top-4 duration-200">
          <div
            className={`border shadow-2xl rounded-xl sm:rounded-2xl p-3 sm:p-4.5 backdrop-blur-xl transition-all ${
              isHighSeverity
                ? 'bg-rose-950/95 border-rose-500/70 shadow-rose-500/30 ring-2 ring-rose-500/40'
                : 'bg-slate-900/95 border-amber-500/70 shadow-amber-500/20 ring-1 ring-amber-500/30'
            }`}
          >
            <div className="flex items-start gap-2.5 sm:gap-3.5">
              <div
                className={`h-8 w-8 sm:h-10 sm:w-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 border ${
                  isHighSeverity
                    ? 'bg-rose-500/25 border-rose-500/50 text-rose-300 animate-pulse'
                    : 'bg-amber-500/25 border-amber-500/50 text-amber-300'
                }`}
              >
                <AlertTriangle className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <span
                    className={`text-[9px] sm:text-[11px] font-extrabold uppercase px-1.5 sm:px-2 py-0.5 rounded-full tracking-wider ${
                      isHighSeverity
                        ? 'bg-rose-500/30 text-rose-200 border border-rose-500/50'
                        : 'bg-amber-500/30 text-amber-200 border border-amber-500/50'
                    }`}
                  >
                    {isHighSeverity ? 'Proctor Warning' : 'Attention Notice'}
                  </span>
                  {strikesCount > 0 && (
                    <span className="text-[9px] sm:text-[11px] font-bold text-slate-300 px-1.5 sm:px-2 py-0.5 rounded-full bg-slate-800/80 border border-slate-700">
                      Strike #{strikesCount}
                    </span>
                  )}
                  <div className="flex items-center gap-1 text-[9px] sm:text-[11px] text-slate-400 ml-auto">
                    <Volume2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    <span className="hidden xs:inline">Audible Alert</span>
                  </div>
                </div>

                <p className="text-xs sm:text-sm font-semibold text-white mt-1 sm:mt-1.5 leading-snug">
                  {activeWarning.message}
                </p>

                <p className="hidden xs:block text-[10px] sm:text-xs text-slate-300 mt-0.5 sm:mt-1">
                  Assessments are strictly recorded and monitored. Repeated violations will result in candidate disqualification.
                </p>

                <div className="mt-2.5 sm:mt-3 flex items-center justify-end">
                  <button
                    onClick={() => setActiveWarning(null)}
                    className={`w-full sm:w-auto text-[11px] sm:text-xs font-bold px-3 py-1.5 sm:px-4 sm:py-1.5 rounded-lg transition-all shadow-md text-center ${
                      isHighSeverity
                        ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
                        : 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/30'
                    }`}
                  >
                    I Understand & Acknowledge
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Fullscreen Re-entry Prompt */}
      {isFullscreenSupported && !status.isFullscreen && (
        <div className="fixed bottom-6 left-6 z-50 animate-bounce">
          <button
            onClick={onRequestFullscreen}
            className="flex items-center gap-2 bg-[#0F392B] hover:bg-[#154636] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl shadow-emerald-950/20 border border-emerald-800 transition-all"
          >
            <Maximize2 className="h-4 w-4" />
            Re-enter Fullscreen Mode
          </button>
        </div>
      )}

      {/* Floating Picture-in-Picture Webcam Monitor Widget in Donezo Clean White / Green Card */}
      <div
        className={`fixed bottom-3 right-3 sm:bottom-6 sm:right-6 z-40 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden transition-all duration-200 ${
          isMinimized ? 'w-auto' : 'w-48 xs:w-56 sm:w-72'
        }`}
      >
        {/* Header Bar */}
        <div
          onClick={() => setIsMinimized(!isMinimized)}
          className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2 cursor-pointer select-none"
        >
          <div className="flex items-center gap-1.5 sm:gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0F392B] shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-900 tracking-wide uppercase">
              AI Proctor
            </span>
            {isMonitoring && (
              <span className="flex h-1.5 w-1.5 sm:h-2 sm:w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-emerald-500"></span>
              </span>
            )}
            {/* When minimized, show short status pill in header */}
            {isMinimized && (
              <span className={`text-[9px] px-1.5 py-0.5 rounded-full border ${statusBadgeBg}`}>
                {statusText}
              </span>
            )}
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsMinimized(!isMinimized);
            }}
            className="text-slate-500 hover:text-slate-900 p-0.5 rounded hover:bg-slate-200/60 transition-colors"
            title={isMinimized ? 'Expand Monitor' : 'Minimize Monitor'}
          >
            {isMinimized ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Video Frame and Vision Indicators (Permanently mounted in DOM so stream & ref never disconnect) */}
        <div
          className={`transition-all duration-200 ${
            isMinimized
              ? 'max-h-0 opacity-0 overflow-hidden pointer-events-none p-0 m-0 border-0'
              : 'p-2 sm:p-3 space-y-2'
          }`}
          style={isMinimized ? { maxHeight: 0, height: 0, padding: 0, margin: 0, overflow: 'hidden' } : undefined}
        >
          <div
            className={`relative aspect-video rounded-lg sm:rounded-xl overflow-hidden bg-black border-2 transition-all ${borderStyle}`}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              // @ts-ignore
              webkit-playsinline="true"
              muted
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                v.play().catch(() => {});
              }}
              className="w-full h-full object-cover transform -scale-x-100"
            />

            {/* Tap to Play Fallback if iOS Safari Low-Power Mode blocks initial autoplay */}
            {status.webcamActive && videoRef.current && videoRef.current.paused && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (videoRef.current) {
                    videoRef.current.muted = true;
                    videoRef.current.play().catch(() => {});
                  }
                }}
                className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-white gap-1 z-10 cursor-pointer"
              >
                <Camera className="h-5 w-5 text-emerald-400 animate-bounce" />
                <span className="text-[10px] font-bold text-emerald-300 underline">Tap to Start Video</span>
              </button>
            )}

            {/* Centering Reticle Overlay */}
            <div className="absolute inset-2 sm:inset-4 border border-dashed border-white/20 rounded pointer-events-none flex items-center justify-center">
              <div className="w-2 h-2 border-t border-l border-white/40 absolute top-0 left-0" />
              <div className="w-2 h-2 border-t border-r border-white/40 absolute top-0 right-0" />
              <div className="w-2 h-2 border-b border-l border-white/40 absolute bottom-0 left-0" />
              <div className="w-2 h-2 border-b border-r border-white/40 absolute bottom-0 right-0" />
            </div>

            {/* Status overlay badge */}
            <div className="absolute top-1.5 left-1.5 right-1.5 flex justify-between items-center pointer-events-none">
              <span
                className={`text-[9px] sm:text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full border backdrop-blur-md ${statusBadgeBg}`}
              >
                {statusText}
              </span>
              <Eye className="h-3 w-3 text-slate-300 drop-shadow" />
            </div>

            {!status.webcamActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-400 gap-0.5 sm:gap-1">
                <CameraOff className="h-4 w-4 sm:h-6 sm:w-6 text-slate-400 animate-pulse" />
                <span className="text-[9px] sm:text-[10px]">Connecting Camera...</span>
              </div>
            )}
          </div>

          {/* Mobile Compact 2-Line Summary (Hidden on Desktop) */}
          <div className="sm:hidden space-y-1 text-[9px]">
            <div className="flex items-center justify-between p-1 rounded-lg bg-slate-50 border border-slate-200/80">
              <span className="text-slate-500 font-medium">Presence:</span>
              <span
                className={`font-semibold flex items-center gap-1 ${
                  !status.webcamActive
                    ? 'text-slate-400'
                    : !status.faceDetected || status.multipleFaces
                    ? 'text-rose-600'
                    : 'text-emerald-700'
                }`}
              >
                {!status.webcamActive ? (
                  <>
                    <CameraOff className="h-2.5 w-2.5" /> Connecting...
                  </>
                ) : !status.faceDetected ? (
                  <>
                    <UserX className="h-2.5 w-2.5" /> Missing
                  </>
                ) : status.multipleFaces ? (
                  <>
                    <Users className="h-2.5 w-2.5" /> Multiple
                  </>
                ) : (
                  <>
                    <UserCheck className="h-2.5 w-2.5" /> 1 Verified
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between p-1 rounded-lg bg-slate-50 border border-slate-200/80">
              <span className="text-slate-500 font-medium">Gaze:</span>
              <span
                className={`font-semibold ${
                  !status.webcamActive
                    ? 'text-slate-400'
                    : status.isLookingAway
                    ? 'text-amber-600'
                    : 'text-emerald-700'
                }`}
              >
                {!status.webcamActive ? 'Calibrating...' : status.isLookingAway ? 'Looking Away' : 'Focused'}
              </span>
            </div>
            {strikesCount > 0 && (
              <div className="flex items-center justify-between px-1.5 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                <span>Strikes:</span>
                <span>{strikesCount} ⚠️</span>
              </div>
            )}
          </div>

          {/* Desktop Detailed Indicators (Hidden on Mobile) */}
          <div className="hidden sm:block space-y-1.5 text-[10px]">
            <div className="flex items-center justify-between p-1.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-slate-500 font-medium">Candidate Presence:</span>
              {!status.webcamActive ? (
                <span className="flex items-center gap-1 font-semibold text-slate-400">
                  <CameraOff className="h-3 w-3" /> Camera Connecting...
                </span>
              ) : !status.faceDetected ? (
                <span className="flex items-center gap-1 font-semibold text-rose-600">
                  <UserX className="h-3 w-3" /> Face Missing
                </span>
              ) : status.multipleFaces ? (
                <span className="flex items-center gap-1 font-semibold text-rose-600">
                  <Users className="h-3 w-3" /> Multiple People
                </span>
              ) : (
                <span className="flex items-center gap-1 font-semibold text-emerald-700">
                  <UserCheck className="h-3 w-3" /> 1 Person Verified
                </span>
              )}
            </div>

            <div className="flex items-center justify-between p-1.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-slate-500 font-medium">Gaze Attention:</span>
              {!status.webcamActive ? (
                <span className="flex items-center gap-1 font-semibold text-slate-400">
                  <Eye className="h-3 w-3" /> Calibrating...
                </span>
              ) : status.isLookingAway ? (
                <span className="flex items-center gap-1 font-semibold text-amber-600">
                  <Eye className="h-3 w-3" /> Looking Away
                </span>
              ) : (
                <span className="flex items-center gap-1 font-semibold text-emerald-700">
                  <Eye className="h-3 w-3" /> Focused on Screen
                </span>
              )}
            </div>

            <div className="flex items-center justify-between p-1.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-slate-500 font-medium">Browser Tab:</span>
              {!status.isFocused ? (
                <span className="flex items-center gap-1 font-semibold text-rose-600 animate-pulse">
                  <AlertTriangle className="h-3 w-3" /> Tab Switched
                </span>
              ) : (
                <span className="flex items-center gap-1 font-semibold text-emerald-700">
                  <ShieldCheck className="h-3 w-3" /> Tab In Focus
                </span>
              )}
            </div>

            <div
              className={`flex items-center justify-between px-2 py-1 rounded-xl border ${
                strikesCount > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
              }`}
            >
              <span className="font-medium">Warning Strikes:</span>
              <span
                className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                  strikesCount > 0 ? 'bg-rose-100 text-rose-800' : 'text-emerald-800'
                }`}
              >
                {strikesCount > 0 ? `${strikesCount} Recorded` : '0 (Compliant)'}
              </span>
            </div>
          </div>

          {/* Hardware Status Bottom Row */}
          <div className="grid grid-cols-2 gap-1 text-[8px] sm:text-[9px] pt-1.5 border-t border-slate-200/80">
            <div className="flex items-center gap-1 text-slate-600 font-medium">
              <Camera
                className={`h-2.5 w-2.5 ${status.webcamActive ? 'text-emerald-700' : 'text-rose-600'}`}
              />
              <span>{status.webcamActive ? 'Cam ON' : 'Cam OFF'}</span>
            </div>
            <div className="flex items-center gap-1 text-slate-600 font-medium">
              <Mic
                className={`h-2.5 w-2.5 ${status.micActive ? 'text-emerald-700' : 'text-rose-600'}`}
              />
              <span>{status.micActive ? 'Mic ON' : 'Mic OFF'}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
