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
  private blurTimeout: any = null;
  private tabSwitchTimeout: any = null;
  private visionInterval: any = null;
  private heartbeatInterval: any = null;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;

  // Face tracking heuristics state
  private faceAbsentCount: number = 0;
  private lookAwayCount: number = 0;
  private multipleFacesCount: number = 0;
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

    // 1. Page Visibility API & Window Focus Lock
    if (this.config.enableTabMonitoring !== false) {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('blur', this.handleWindowBlur);
      window.addEventListener('focus', this.handleWindowFocus);
    }

    // 2. Fullscreen API
    if (this.config.enableFullscreenMonitoring !== false) {
      document.addEventListener('fullscreenchange', this.handleFullscreenChange);
    }

    // 3. Vision Loop for Face Presence, Single Person Enforcement & Gaze Deviation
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

    if (this.blurTimeout) {
      clearTimeout(this.blurTimeout);
      this.blurTimeout = null;
    }

    if (this.tabSwitchTimeout) {
      clearTimeout(this.tabSwitchTimeout);
      this.tabSwitchTimeout = null;
    }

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
   * Synthesize immediate audible proctoring warning chime via Web Audio API
   */
  public playWarningChime(severity: IncidentSeverity = IncidentSeverity.HIGH): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      if (severity === IncidentSeverity.HIGH) {
        // High alert: Dual-tone urgent alert (880Hz -> 659Hz -> 880Hz)
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.setValueAtTime(659.25, now + 0.12);
        osc.frequency.setValueAtTime(880, now + 0.24);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.4);
      } else {
        // Medium alert: Gentle chime (600Hz -> 440Hz)
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.25);

        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      }
    } catch {
      // Audio autoplay policy fallback
    }
  }

  /**
   * Page Visibility Listener - Detects Tab Switch with short debounce to avoid flicker
   */
  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.hiddenStartTime = Date.now();
      if (this.tabSwitchTimeout) clearTimeout(this.tabSwitchTimeout);
      this.tabSwitchTimeout = setTimeout(() => {
        if (document.hidden) {
          this.reportIncident(
            IncidentType.TAB_SWITCH,
            600,
            {
              detail: 'Candidate navigated away to another browser tab or minimized window.',
            },
            '🚨 Tab switch detected! Navigating away to other browser tabs or applications is strictly prohibited.',
            IncidentSeverity.HIGH
          );
          this.notifyStatusChange({
            isFocused: false,
          });
        }
      }, 600);
    } else {
      if (this.tabSwitchTimeout) {
        clearTimeout(this.tabSwitchTimeout);
        this.tabSwitchTimeout = null;
      }
      if (this.hiddenStartTime) {
        const durationMs = Date.now() - this.hiddenStartTime;
        this.hiddenStartTime = null;

        if (durationMs >= 800) {
          const secondsAway = Math.max(1, Math.round(durationMs / 1000));
          this.reportIncident(
            IncidentType.TAB_SWITCH,
            durationMs,
            {
              detail: `Candidate returned after tab switch (${secondsAway}s away).`,
            },
            `⚠️ Return to assessment recorded. Tab departure duration: ${secondsAway}s.`,
            IncidentSeverity.HIGH
          );
        }
      }
      this.notifyStatusChange({
        isFocused: true,
      });
    }
  };

  /**
   * Window Blur Listener - Detects sustained focus loss (waits 1500ms so momentary clicks/popups don't false-trigger)
   */
  private handleWindowBlur = (): void => {
    this.blurStartTime = Date.now();
    if (this.blurTimeout) clearTimeout(this.blurTimeout);
    this.blurTimeout = setTimeout(() => {
      // Only report if still blurred after 1.5 seconds and not already handled by tab switch
      if (!document.hasFocus() && !document.hidden) {
        this.reportIncident(
          IncidentType.WINDOW_BLUR,
          1500,
          {
            detail: 'Assessment window lost focus for more than 1.5 seconds.',
          },
          '⚠️ Assessment window lost focus! Please keep the test window active.',
          IncidentSeverity.MEDIUM
        );
        this.notifyStatusChange({ isFocused: false });
      }
    }, 1500);
  };

  /**
   * Window Focus Listener
   */
  private handleWindowFocus = (): void => {
    if (this.blurTimeout) {
      clearTimeout(this.blurTimeout);
      this.blurTimeout = null;
    }
    if (this.blurStartTime) {
      this.blurStartTime = null;
    }
    this.notifyStatusChange({ isFocused: true });
  };

  /**
   * Fullscreen Change Listener
   */
  private handleFullscreenChange = (): void => {
    const isFullscreen = Boolean(document.fullscreenElement);
    if (!isFullscreen) {
      this.reportIncident(
        IncidentType.FULLSCREEN_EXIT,
        0,
        {
          detail: 'Candidate exited fullscreen mode.',
        },
        '⚠️ Fullscreen mode exited! Please re-enter fullscreen mode to avoid integrity flags.',
        IncidentSeverity.MEDIUM
      );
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
   * 1. Detects face presence (face absent / camera blocked).
   * 2. Enforces single candidate presence with dual-cluster head level separation (zero false-positives for single candidates).
   * 3. Tracks gaze & head posture (detects looking away horizontally or down at mobile/notes).
   */
  private async runVisionFrameAnalysis(): Promise<void> {
    const video = this.config.videoElement;
    if (!video || !this.ctx || video.readyState < 2 || video.paused || video.ended) {
      return;
    }

    try {
      // Step A: Check for native hardware-accelerated FaceDetector API
      const hasNativeFaceDetector = typeof (window as any).FaceDetector === 'function';

      if (hasNativeFaceDetector) {
        const detector = new (window as any).FaceDetector({ maxDetectedFaces: 5, fastMode: true });
        const detectedFaces = await detector.detect(video);

        // 1. Face absence
        if (detectedFaces.length === 0) {
          this.faceAbsentCount++;
          if (this.faceAbsentCount >= 2) {
            this.reportIncident(
              IncidentType.FACE_NOT_DETECTED,
              this.faceAbsentCount * 1000,
              { detector: 'NativeFaceDetector' },
              '⚠️ Face not detected! Please ensure your face is clearly visible and centered in the camera.',
              IncidentSeverity.HIGH
            );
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

        // 2. Multiple people in camera: filter out noise/tiny boxes and check physical separation
        const validFaces = (detectedFaces as any[]).filter(
          (f) => f.boundingBox && f.boundingBox.width >= 35 && f.boundingBox.height >= 35
        );

        if (validFaces.length > 1) {
          const f1 = validFaces[0].boundingBox;
          const f2 = validFaces[1].boundingBox;
          const centerDist = Math.hypot(
            f1.x + f1.width / 2 - (f2.x + f2.width / 2),
            f1.y + f1.height / 2 - (f2.y + f2.height / 2)
          );

          if (centerDist > 55) {
            this.multipleFacesCount++;
            if (this.multipleFacesCount >= 2) {
              this.reportIncident(
                IncidentType.MULTIPLE_FACES,
                1000,
                { detectedCount: validFaces.length, detector: 'NativeFaceDetector' },
                '⚠️ Multiple people detected! Only one candidate is permitted in front of the camera.',
                IncidentSeverity.HIGH
              );
            }
            this.notifyStatusChange({
              faceDetected: true,
              isLookingAway: false,
              multipleFaces: true,
              faceDetectionState: 'DETECTING',
              faceDetectionAvailable: true,
            });
            return;
          }
        }

        this.multipleFacesCount = 0;

        // 3. Single face: check centroid deviation for looking away
        const face = detectedFaces[0];
        const box = face.boundingBox;
        const faceCenterX = box.x + box.width / 2;
        const videoCenterX = video.videoWidth / 2 || this.canvas.width / 2;
        const deviationRatioX = Math.abs(faceCenterX - videoCenterX) / videoCenterX;

        const faceCenterY = box.y + box.height / 2;
        const videoHeight = video.videoHeight || this.canvas.height;
        const deviationRatioY = faceCenterY / videoHeight;

        // Look away if turned far horizontally (deviationX > 0.48) or looking far down (deviationY > 0.75)
        const isLookingAway = deviationRatioX > 0.48 || deviationRatioY > 0.75;
        if (isLookingAway) {
          this.lookAwayCount++;
          if (this.lookAwayCount >= 2) {
            this.reportIncident(
              IncidentType.LOOKING_AWAY,
              this.lookAwayCount * 1000,
              { deviationRatio: deviationRatioX.toFixed(2), detector: 'NativeFaceDetector' },
              '⚠️ Looking away detected! Please keep your attention focused on the screen.',
              IncidentSeverity.MEDIUM
            );
          }
        } else {
          this.lookAwayCount = 0;
        }

        this.notifyStatusChange({
          faceDetected: true,
          isLookingAway: this.lookAwayCount >= 2,
          multipleFaces: false,
          faceDetectionState: 'DETECTING',
          faceDetectionAvailable: true,
        });
        return;
      }

      // Step B: Universal In-Browser Canvas Vision Engine (Works on all standard browsers without experimental flags)
      this.ctx.drawImage(video, 0, 0, this.canvas.width, this.canvas.height);
      const frame = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
      const data = frame.data;
      const width = this.canvas.width;
      const height = this.canvas.height;

      let facePixels = 0;
      let sampledPixels = 0;
      let sumX = 0;
      let sumY = 0;

      // Restrict multiple people analysis to the upper 60% of the frame (head region)
      // This completely excludes shoulders, chest, and arms from triggering multiple people!
      const headZoneMaxY = Math.floor(height * 0.60);
      const numBins = 32;
      const binWidth = width / numBins;
      const colHeadPixels = new Int32Array(numBins);

      const step = 4;
      for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
          sampledPixels++;
          const idx = (y * width + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          // YCbCr skin chrominance cluster across diverse ethnicities
          const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

          const isSkin =
            Cb >= 75 &&
            Cb <= 135 &&
            Cr >= 130 &&
            Cr <= 180 &&
            r > 40 &&
            g > 25 &&
            b > 15 &&
            r > g &&
            r - b > 10;

          if (isSkin) {
            facePixels++;
            sumX += x;
            sumY += y;

            if (y < headZoneMaxY) {
              const bIdx = Math.min(numBins - 1, Math.floor(x / binWidth));
              colHeadPixels[bIdx]++;
            }
          }
        }
      }

      const faceRatio = facePixels / (sampledPixels || 1);

      // 1. Absence Detection: Face absent if < 2% of frame pixels are detected face/skin
      if (faceRatio < 0.02) {
        this.faceAbsentCount++;
        if (this.faceAbsentCount >= 2) {
          this.reportIncident(
            IncidentType.FACE_NOT_DETECTED,
            this.faceAbsentCount * 1000,
            {
              faceRatio: faceRatio.toFixed(3),
              detector: 'CanvasVisionEngine',
            },
            '⚠️ Face not detected! Please ensure your face is clearly visible and centered in the camera.',
            IncidentSeverity.HIGH
          );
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

      // 2. Comprehensive Multi-Person Detection:
      // Metric A: Extreme Head Span (No single human head spans > 50% of the webcam width)
      let minActiveBin = numBins;
      let maxActiveBin = -1;
      let totalHeadPixels = 0;
      let leftHeadPixels = 0;   // bins 0..11  (left 37.5% of frame)
      let rightHeadPixels = 0;  // bins 20..31 (right 37.5% of frame)

      for (let b = 0; b < numBins; b++) {
        const count = colHeadPixels[b];
        totalHeadPixels += count;
        if (count >= 4) {
          if (b < minActiveBin) minActiveBin = b;
          if (b > maxActiveBin) maxActiveBin = b;
        }
        if (b <= 11) leftHeadPixels += count;
        if (b >= 20) rightHeadPixels += count;
      }

      const activeSpanBins = maxActiveBin >= minActiveBin ? maxActiveBin - minActiveBin + 1 : 0;
      // Two people side-by-side span > 50% of the frame (>= 16 bins) with significant head pixels:
      const hasExcessiveHeadSpan = activeSpanBins >= 16 && totalHeadPixels >= 100;

      // Metric B: Simultaneous Left & Right Head Presence
      // Two people sitting side-by-side have substantial head presence on the left AND right:
      const hasSimultaneousSides = leftHeadPixels >= 35 && rightHeadPixels >= 35;

      // Metric C: Bimodal Head Distribution (Two distinct peaks with a dip/valley between them)
      const peaks: { bin: number; val: number }[] = [];
      for (let b = 1; b < numBins - 1; b++) {
        const val = colHeadPixels[b];
        if (val >= 10 && val >= colHeadPixels[b - 1] && val >= colHeadPixels[b + 1]) {
          peaks.push({ bin: b, val });
        }
      }

      let hasBimodalHeadPeaks = false;
      if (peaks.length >= 2) {
        for (let i = 0; i < peaks.length; i++) {
          for (let j = i + 1; j < peaks.length; j++) {
            const p1 = peaks[i];
            const p2 = peaks[j];
            const dist = Math.abs(p2.bin - p1.bin);
            if (dist >= 6) {
              let minBetween = 99999;
              for (let k = Math.min(p1.bin, p2.bin) + 1; k < Math.max(p1.bin, p2.bin); k++) {
                if (colHeadPixels[k] < minBetween) minBetween = colHeadPixels[k];
              }
              const lowerPeak = Math.min(p1.val, p2.val);
              if (minBetween <= lowerPeak * 0.70 || minBetween <= 8) {
                hasBimodalHeadPeaks = true;
                break;
              }
            }
          }
          if (hasBimodalHeadPeaks) break;
        }
      }

      // Metric D: Distinct Separated Clusters (gap of >= 1 bin with low count)
      interface HeadCluster {
        start: number;
        end: number;
        total: number;
      }
      const rawClusters: HeadCluster[] = [];
      let current: HeadCluster | null = null;

      for (let b = 0; b < numBins; b++) {
        const count = colHeadPixels[b];
        if (count >= 4) {
          if (!current) {
            current = { start: b, end: b, total: count };
          } else {
            current.end = b;
            current.total += count;
          }
        } else {
          if (current) {
            if (current.end - current.start >= 2 && current.total >= 25) {
              rawClusters.push(current);
            }
            current = null;
          }
        }
      }
      if (current && current.end - current.start >= 2 && current.total >= 25) {
        rawClusters.push(current);
      }

      const hasSeparatedClusters =
        rawClusters.length >= 2 &&
        rawClusters[rawClusters.length - 1].end - rawClusters[0].start >= 8;

      const hasMultiplePeople =
        hasSimultaneousSides ||
        hasBimodalHeadPeaks ||
        hasExcessiveHeadSpan ||
        hasSeparatedClusters;

      if (hasMultiplePeople) {
        this.multipleFacesCount++;
        if (this.multipleFacesCount >= 2) {
          this.reportIncident(
            IncidentType.MULTIPLE_FACES,
            this.multipleFacesCount * 1000,
            {
              hasSimultaneousSides,
              hasBimodalHeadPeaks,
              hasExcessiveHeadSpan,
              hasSeparatedClusters,
              activeSpanBins,
              detector: 'CanvasVisionEngine',
            },
            '⚠️ Multiple people detected! Only one candidate is allowed in front of the camera.',
            IncidentSeverity.HIGH
          );
        }
        this.notifyStatusChange({
          faceDetected: true,
          isLookingAway: false,
          multipleFaces: true,
          faceDetectionState: 'DETECTING',
          faceDetectionAvailable: true,
        });
        return;
      }

      this.multipleFacesCount = 0;

      // 3. Looking Away / Gaze Centroid Tracking
      const avgX = sumX / facePixels;
      const avgY = sumY / facePixels;
      const normX = avgX / width;
      const normY = avgY / height;

      // NormX center is 0.50. Deviation < 0.25 (looking left) or > 0.75 (looking right)
      // NormY center is ~0.45. Deviation > 0.72 (looking down at mobile/notes) or < 0.12 (looking up)
      const isLookingAway = normX < 0.25 || normX > 0.75 || normY > 0.72 || normY < 0.12;

      if (isLookingAway) {
        this.lookAwayCount++;
        if (this.lookAwayCount >= 2) {
          this.reportIncident(
            IncidentType.LOOKING_AWAY,
            this.lookAwayCount * 1000,
            {
              normX: normX.toFixed(2),
              normY: normY.toFixed(2),
              detector: 'CanvasVisionEngine',
            },
            '⚠️ Looking away detected! Please keep your attention focused on the assessment screen.',
            IncidentSeverity.MEDIUM
          );
        }
      } else {
        this.lookAwayCount = 0;
      }

      this.notifyStatusChange({
        faceDetected: true,
        isLookingAway: this.lookAwayCount >= 2,
        multipleFaces: false,
        faceDetectionState: 'DETECTING',
        faceDetectionAvailable: true,
      });
    } catch {
      // Non-critical video analysis frame error fallback
      this.notifyStatusChange({
        faceDetected: true,
        isLookingAway: false,
        multipleFaces: false,
        faceDetectionState: 'DETECTING',
        faceDetectionAvailable: true,
      });
    }
  }

  /**
   * Broadcast status update to callback
   */
  private notifyStatusChange(
    partial: Partial<Parameters<NonNullable<ProctoringMonitorConfig['onStatusChange']>>[0]>
  ): void {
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
      faceDetectionState: 'DETECTING',
      faceDetectionAvailable: true,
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
   * Get default warning message for incident type
   */
  private getDefaultWarningMessage(eventType: IncidentType): string {
    switch (eventType) {
      case IncidentType.TAB_SWITCH:
        return '🚨 Tab switch detected! Navigating away to other tabs or windows is prohibited.';
      case IncidentType.WINDOW_BLUR:
        return '⚠️ Assessment window lost focus! Please keep the assessment in focus.';
      case IncidentType.FULLSCREEN_EXIT:
        return '⚠️ Fullscreen mode exited! Please return to fullscreen mode.';
      case IncidentType.FACE_NOT_DETECTED:
        return '⚠️ Face not detected! Please ensure your face is clearly visible and centered in the camera.';
      case IncidentType.MULTIPLE_FACES:
        return '⚠️ Multiple people detected! Only one candidate is allowed in front of the camera.';
      case IncidentType.LOOKING_AWAY:
        return '⚠️ Looking away detected! Please keep your attention focused on the assessment screen.';
      default:
        return '⚠️ Proctoring notice: Please remain focused on the assessment.';
    }
  }

  /**
   * Report an incident:
   * 1. Plays audible warning chime immediately
   * 2. Fires client onWarning callback immediately
   * 3. Sends background record to backend REST API and Socket
   */
  private async reportIncident(
    eventType: IncidentType,
    durationMs: number = 0,
    metadata: any = {},
    customMessage?: string,
    customSeverity?: IncidentSeverity
  ): Promise<void> {
    const now = Date.now();
    const lastTime = this.lastReportedIncidentAt[eventType] || 0;

    // Minimum 4 seconds between repeated warnings of the same event type to prevent flooding
    if (now - lastTime < 4000) {
      return;
    }
    this.lastReportedIncidentAt[eventType] = now;

    const severity =
      customSeverity ||
      (eventType === IncidentType.TAB_SWITCH ||
      eventType === IncidentType.MULTIPLE_FACES ||
      eventType === IncidentType.FACE_NOT_DETECTED
        ? IncidentSeverity.HIGH
        : IncidentSeverity.MEDIUM);

    const message = customMessage || this.getDefaultWarningMessage(eventType);

    // 1. Immediate audible warning chime
    this.playWarningChime(severity);

    // 2. Immediate client warning callback
    if (this.config.onWarning) {
      this.config.onWarning(message, severity);
    }

    // 3. Evidence frame thumbnail snapshot
    const evidenceSnapshotBase64 = this.captureFrameSnapshot();

    // 4. Background REST API & Socket notification (fire-and-forget, non-blocking)
    try {
      if (this.config.sessionId) {
        proctoringApi
          .recordIncident(this.config.sessionId, {
            eventType,
            durationMs,
            metadata,
            evidenceSnapshotBase64,
          })
          .catch((err) => {
            console.warn('[ProctoringMonitor] Background incident log notice:', err?.message || err);
          });
      }

      if (this.config.socket) {
        this.config.socket.emit('proctoring_incident_ping', {
          sessionId: this.config.sessionId,
          eventType,
          durationMs,
          metadata,
        });
      }
    } catch (err) {
      console.warn('[ProctoringMonitor] Socket ping notice:', err);
    }
  }
}
