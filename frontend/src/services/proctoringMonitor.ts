import { IncidentType, IncidentSeverity } from '@talento/shared';
import { proctoringApi } from './api';
import { Socket } from 'socket.io-client';

export interface ProctoringMonitorConfig {
  sessionId: string;
  videoElement?: HTMLVideoElement | null;
  socket?: Socket | null;
  enableFullscreenMonitoring?: boolean;
  enableTabMonitoring?: boolean;
  enableFaceTracking?: boolean;
  onWarning?: (message: string, severity: IncidentSeverity) => void;
  onStatusChange?: (status: {
    faceDetected: boolean;
    isLookingAway: boolean;
    multipleFaces: boolean;
    isFullscreen: boolean;
    isFocused: boolean;
    webcamActive: boolean;
    micActive: boolean;
    faceDetectionState?: 'READY' | 'DETECTING' | 'UNAVAILABLE' | 'UNKNOWN' | 'ERROR';
    faceDetectionAvailable?: boolean;
    modelLimitationNotice?: string;
  }) => void;
}

export class ProctoringMonitor {
  private config: ProctoringMonitorConfig;
  private isRunning: boolean = false;
  private hiddenStartTime: number | null = null;
  private blurStartTime: number | null = null;
  private visionInterval: any = null;
  private heartbeatInterval: any = null;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;

  // Face tracking heuristics state
  private faceAbsentCount: number = 0;
  private lookAwayCount: number = 0;
  private lastReportedIncidentAt: Record<string, number> = {};

  constructor(config: ProctoringMonitorConfig) {
    this.config = config;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 320;
    this.canvas.height = 240;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  /**
   * Start proctoring listeners and vision polling
   */
  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;

    // 1. Page Visibility API
    if (this.config.enableTabMonitoring !== false) {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('blur', this.handleWindowBlur);
      window.addEventListener('focus', this.handleWindowFocus);
    }

    // 2. Fullscreen API
    if (this.config.enableFullscreenMonitoring !== false) {
      document.addEventListener('fullscreenchange', this.handleFullscreenChange);
    }

    // 3. Vision Loop for Face & Gaze Tracking
    if (this.config.enableFaceTracking !== false) {
      this.visionInterval = setInterval(() => {
        this.runVisionFrameAnalysis();
      }, 1000);
    }

    // 4. Periodic Heartbeat to Server
    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeat();
    }, 5000);
  }

  /**
   * Stop proctoring listeners and clear intervals
   */
  stop(): void {
    this.isRunning = false;

    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('focus', this.handleWindowFocus);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);

    if (this.visionInterval) {
      clearInterval(this.visionInterval);
      this.visionInterval = null;
    }

    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Update video element reference (e.g. when camera stream mounts)
   */
  setVideoElement(video: HTMLVideoElement | null): void {
    this.config.videoElement = video;
  }

  /**
   * Page Visibility Listener
   */
  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.hiddenStartTime = Date.now();
    } else {
      if (this.hiddenStartTime) {
        const durationMs = Date.now() - this.hiddenStartTime;
        this.hiddenStartTime = null;

        if (durationMs >= 500) {
          this.reportIncident(IncidentType.TAB_SWITCH, durationMs, {
            detail: 'Candidate navigated away to another browser tab or minimized window.',
          });
        }
      }
    }
  };

  /**
   * Window Blur Listener
   */
  private handleWindowBlur = (): void => {
    this.blurStartTime = Date.now();
  };

  /**
   * Window Focus Listener
   */
  private handleWindowFocus = (): void => {
    if (this.blurStartTime) {
      const durationMs = Date.now() - this.blurStartTime;
      this.blurStartTime = null;

      // Only trigger if not already handled by visibilitychange tab switch
      if (durationMs >= 1500 && !document.hidden) {
        this.reportIncident(IncidentType.WINDOW_BLUR, durationMs, {
          detail: 'Assessment window lost operating system focus.',
        });
      }
    }
  };

  /**
   * Fullscreen Change Listener
   */
  private handleFullscreenChange = (): void => {
    const isFullscreen = Boolean(document.fullscreenElement);
    if (!isFullscreen) {
      this.reportIncident(IncidentType.FULLSCREEN_EXIT, 0, {
        detail: 'Candidate exited fullscreen mode.',
      });
    }

    this.notifyStatusChange({
      isFullscreen,
    });
  };

  /**
   * Capture Frame Thumbnail as Base64 for Visual Evidence
   */
  private captureFrameSnapshot(): string | undefined {
    const video = this.config.videoElement;
    if (!video || !this.ctx || video.readyState < 2) return undefined;

    try {
      this.ctx.drawImage(video, 0, 0, this.canvas.width, this.canvas.height);
      return this.canvas.toDataURL('image/jpeg', 0.6);
    } catch {
      return undefined;
    }
  }

  /**
   * Run Computer Vision Frame Analysis on Webcam Stream
   * - Uses platform native FaceDetector API (Shape Detection API) if supported.
   * - If native ML face detection is unavailable (e.g. standard Chrome without experimental flags, Firefox, Safari),
   *   the system reports status as UNAVAILABLE and strictly REFRAINS from logging false-positive FACE_NOT_DETECTED
   *   or MULTIPLE_FACES incidents based on raw pixel heuristics.
   * - Gaze deviation is recorded purely as a non-punitive screen-attention observation.
   */
  private async runVisionFrameAnalysis(): Promise<void> {
    const video = this.config.videoElement;
    if (!video || !this.ctx || video.readyState < 2 || video.paused || video.ended) {
      return;
    }

    try {
      // Feature check: Browser Shape Detection API
      const hasNativeFaceDetector = typeof (window as any).FaceDetector === 'function';

      if (!hasNativeFaceDetector) {
        // Model is unavailable in standard browser runtime without experimental flags.
        // ETHICAL REQUIREMENT: Face absence or multiple faces MUST NOT be inferred from skin tone or edge density.
        // Gracefully report UNAVAILABLE state without generating false punitive incident penalties.
        this.notifyStatusChange({
          faceDetected: true,
          isLookingAway: false,
          multipleFaces: false,
          faceDetectionState: 'UNAVAILABLE',
          faceDetectionAvailable: false,
          modelLimitationNotice:
            'Platform FaceDetector API is unavailable in this browser. Automated face-absence and multi-face flags are safely held in advisory mode to prevent demographic and ambient bias.',
        });
        return;
      }

      // Hardware-accelerated FaceDetector API
      const detector = new (window as any).FaceDetector({ maxDetectedFaces: 5, fastMode: true });
      const detectedFaces = await detector.detect(video);

      if (detectedFaces.length === 0) {
        this.faceAbsentCount++;
        if (this.faceAbsentCount >= 3) {
          this.reportIncident(IncidentType.FACE_NOT_DETECTED, this.faceAbsentCount * 1000, {
            detail: 'No human face detected in webcam video frame via hardware face detector.',
            detector: 'NativeFaceDetector',
          });
        }
        this.notifyStatusChange({
          faceDetected: false,
          isLookingAway: false,
          multipleFaces: false,
          faceDetectionState: 'DETECTING',
          faceDetectionAvailable: true,
        });
        return;
      }

      this.faceAbsentCount = 0;

      // Multiple faces based strictly on actual detected face instances
      if (detectedFaces.length > 1) {
        this.reportIncident(IncidentType.MULTIPLE_FACES, 1000, {
          detectedCount: detectedFaces.length,
          detail: `${detectedFaces.length} face instances detected simultaneously in webcam frame.`,
          detector: 'NativeFaceDetector',
        });
        this.notifyStatusChange({
          faceDetected: true,
          isLookingAway: false,
          multipleFaces: true,
          faceDetectionState: 'DETECTING',
          faceDetectionAvailable: true,
        });
        return;
      }

      // Single face: check bounding box centroid deviation (non-punitive gaze attention metric)
      const face = detectedFaces[0];
      const box = face.boundingBox;
      const faceCenterX = box.x + box.width / 2;
      const videoCenterX = video.videoWidth / 2 || this.canvas.width / 2;
      const deviationRatio = Math.abs(faceCenterX - videoCenterX) / videoCenterX;

      const isLookingAway = deviationRatio > 0.55;
      if (isLookingAway) {
        this.lookAwayCount++;
        if (this.lookAwayCount >= 4) {
          this.reportIncident(IncidentType.LOOKING_AWAY, this.lookAwayCount * 1000, {
            deviationRatio: deviationRatio.toFixed(2),
            detail: 'Gaze / head centroid turned significantly away from main workspace.',
            detector: 'NativeFaceDetector',
          });
        }
      } else {
        this.lookAwayCount = 0;
      }

      this.notifyStatusChange({
        faceDetected: true,
        isLookingAway,
        multipleFaces: false,
        faceDetectionState: 'DETECTING',
        faceDetectionAvailable: true,
      });
    } catch {
      // Non-critical video analysis frame error: report ERROR/UNKNOWN without logging false incidents
      this.notifyStatusChange({
        faceDetected: true,
        isLookingAway: false,
        multipleFaces: false,
        faceDetectionState: 'ERROR',
        faceDetectionAvailable: false,
      });
    }
  }

  /**
   * Broadcast status update to callback
   */
  private notifyStatusChange(partial: Partial<Parameters<NonNullable<ProctoringMonitorConfig['onStatusChange']>>[0]>): void {
    if (!this.config.onStatusChange) return;

    const isFullscreen = Boolean(document.fullscreenElement);
    const isFocused = !document.hidden;
    const video = this.config.videoElement;
    const webcamActive = Boolean(video && video.srcObject && (video.srcObject as MediaStream).active);

    this.config.onStatusChange({
      faceDetected: true,
      isLookingAway: false,
      multipleFaces: false,
      isFullscreen,
      isFocused,
      webcamActive,
      micActive: true,
      ...partial,
    });
  }

  /**
   * Send heartbeat to server
   */
  private sendHeartbeat(): void {
    if (!this.config.socket) return;

    const video = this.config.videoElement;
    const webcamActive = Boolean(video && video.srcObject && (video.srcObject as MediaStream).active);
    const isFullscreen = Boolean(document.fullscreenElement);
    const isFocused = !document.hidden;

    this.config.socket.emit('proctoring_heartbeat', {
      sessionId: this.config.sessionId,
      webcamActive,
      micActive: true,
      isFullscreen,
      isFocused,
    });
  }

  /**
   * Report an incident to backend REST API & Socket
   */
  private async reportIncident(eventType: IncidentType, durationMs: number = 0, metadata: any = {}): Promise<void> {
    const now = Date.now();
    const lastTime = this.lastReportedIncidentAt[eventType] || 0;

    // Debounce to prevent flooding the backend with duplicate consecutive events
    if (now - lastTime < 5000) {
      return;
    }
    this.lastReportedIncidentAt[eventType] = now;

    const evidenceSnapshotBase64 = this.captureFrameSnapshot();

    try {
      const res = await proctoringApi.recordIncident(this.config.sessionId, {
        eventType,
        durationMs,
        metadata,
        evidenceSnapshotBase64,
      });

      const warningMessage = res.data?.data?.warningMessage || 'Assessment proctoring notice.';
      const severity = res.data?.data?.event?.severity || IncidentSeverity.LOW;

      if (this.config.onWarning) {
        this.config.onWarning(warningMessage, severity);
      }

      // Also ping via socket for low latency
      if (this.config.socket) {
        this.config.socket.emit('proctoring_incident_ping', {
          sessionId: this.config.sessionId,
          eventType,
          durationMs,
          metadata,
        });
      }
    } catch (err) {
      console.error('[ProctoringMonitor] Failed to record proctoring incident:', err);
    }
  }
}
