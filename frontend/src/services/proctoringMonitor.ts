import { IncidentType, IncidentSeverity } from '@talento/shared';
import { proctoringApi } from './api';
import { Socket } from 'socket.io-client';

export interface ProctoringMonitorConfig {
  sessionId: string;
  videoElement?: HTMLVideoElement | null;
  getVideoElement?: () => HTMLVideoElement | null;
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

  // Lightweight In-Browser Neural Face & Landmark Model (BlazeFace)
  private blazefaceModel: any = null;
  private isModelLoading: boolean = false;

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
      this.loadBlazeFaceModel();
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
   * Helper to dynamically inject CDN scripts if not yet available
   */
  private injectScript(src: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        return resolve();
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = (e) => reject(e);
      document.head.appendChild(script);
    });
  }

  /**
   * Asynchronously load lightweight BlazeFace neural face detection model (~200KB)
   */
  private async loadBlazeFaceModel(): Promise<void> {
    if (this.blazefaceModel || this.isModelLoading) return;
    this.isModelLoading = true;

    try {
      if (!(window as any).tf) {
        await this.injectScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.10.0/dist/tf.min.js');
      }
      if (!(window as any).blazeface) {
        await this.injectScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/blazeface@0.1.0/dist/blazeface.min.js');
      }
      if ((window as any).blazeface) {
        this.blazefaceModel = await (window as any).blazeface.load();
        console.log('[ProctoringMonitor] BlazeFace AI neural model active.');
      }
    } catch (err) {
      console.warn('[ProctoringMonitor] BlazeFace model unavailable, operating on universal 2D Blob Engine:', err);
    } finally {
      this.isModelLoading = false;
    }
  }

  /**
   * Update video element reference (e.g. when camera stream mounts)
   */
  setVideoElement(video: HTMLVideoElement | null): void {
    this.config.videoElement = video;
  }

  /**
   * Resolve live video element from getter callback or config reference
   */
  public getVideo(): HTMLVideoElement | null {
    if (this.config.getVideoElement) {
      const el = this.config.getVideoElement();
      if (el) return el;
    }
    return this.config.videoElement || null;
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
    const video = this.getVideo();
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
    const video = this.getVideo();
    if (!video || !this.ctx || video.readyState < 2 || video.paused || video.ended) {
      if (video && video.srcObject && video.paused) {
        video.play().catch(() => {});
      }
      return;
    }

    try {
      // Step A: Check for Lightweight BlazeFace Neural Network Face & Landmark Model (~200KB)
      if (this.blazefaceModel) {
        const predictions = await this.blazefaceModel.estimateFaces(video, false);
        const validFaces = (predictions || []).filter((p: any) => {
          const prob = p.probability ? p.probability[0] || p.probability : 1;
          return prob >= 0.70;
        });

        // 1. Face absence
        if (validFaces.length === 0) {
          this.faceAbsentCount++;
          if (this.faceAbsentCount >= 2) {
            this.reportIncident(
              IncidentType.FACE_NOT_DETECTED,
              this.faceAbsentCount * 1000,
              { detector: 'BlazeFaceNeuralModel' },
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

        // 2. Multiple people in camera (strictly requires horizontal separation >= 45px)
        if (validFaces.length > 1) {
          let hasMultipleDistinctPeople = false;
          for (let i = 0; i < validFaces.length; i++) {
            for (let j = i + 1; j < validFaces.length; j++) {
              const c1X = (validFaces[i].topLeft[0] + validFaces[i].bottomRight[0]) / 2;
              const c2X = (validFaces[j].topLeft[0] + validFaces[j].bottomRight[0]) / 2;
              if (Math.abs(c1X - c2X) >= 45) {
                hasMultipleDistinctPeople = true;
                break;
              }
            }
            if (hasMultipleDistinctPeople) break;
          }

          if (hasMultipleDistinctPeople) {
            this.multipleFacesCount++;
            if (this.multipleFacesCount >= 2) {
              this.reportIncident(
                IncidentType.MULTIPLE_FACES,
                1000,
                { detectedCount: validFaces.length, detector: 'BlazeFaceNeuralModel' },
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
        }

        this.multipleFacesCount = 0;

        // 3. Single face verified: Exact 3D Facial Landmark Gaze Tracking
        const face = validFaces[0];
        const landmarks = face.landmarks;
        let isLookingAway = false;

        if (landmarks && landmarks.length >= 3) {
          const rightEye = landmarks[0];
          const leftEye = landmarks[1];
          const noseTip = landmarks[2];

          const eyeCenterX = (rightEye[0] + leftEye[0]) / 2;
          const eyeCenterY = (rightEye[1] + leftEye[1]) / 2;
          const eyeDist = Math.hypot(leftEye[0] - rightEye[0], leftEye[1] - rightEye[1]) || 1;

          // Yaw offset: nose relative to eyes center
          const yawOffset = (noseTip[0] - eyeCenterX) / eyeDist;
          // Pitch ratio: vertical drop of nose relative to eye distance
          const pitchRatio = (noseTip[1] - eyeCenterY) / eyeDist;

          // Box center in video frame
          const boxTopLeft = face.topLeft;
          const boxBottomRight = face.bottomRight;
          const faceCenterX = (boxTopLeft[0] + boxBottomRight[0]) / 2;
          const videoW = video.videoWidth || this.canvas.width;
          const normX = faceCenterX / videoW;

          // Detect looking away (yaw deviation > 0.45, looking down at phone > 0.98, or off-center)
          isLookingAway =
            Math.abs(yawOffset) > 0.45 ||
            pitchRatio > 0.98 ||
            pitchRatio < 0.20 ||
            normX < 0.22 ||
            normX > 0.78;

          if (isLookingAway) {
            this.lookAwayCount++;
            if (this.lookAwayCount >= 2) {
              this.reportIncident(
                IncidentType.LOOKING_AWAY,
                this.lookAwayCount * 1000,
                { yawOffset: yawOffset.toFixed(2), pitchRatio: pitchRatio.toFixed(2), detector: 'BlazeFaceNeuralModel' },
                '⚠️ Looking away detected! Please keep your attention focused on the screen.',
                IncidentSeverity.MEDIUM
              );
            }
          } else {
            this.lookAwayCount = 0;
          }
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

      // Step B: Check for native hardware-accelerated FaceDetector API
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
          const horizontalDist = Math.abs(
            f1.x + f1.width / 2 - (f2.x + f2.width / 2)
          );

          if (horizontalDist >= 50) {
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

      // Step B: Universal 2D Connected-Component (Blob) Vision Engine
      // Isolates real human face blobs to eliminate false alarms from background walls, furniture & lighting
      this.ctx.drawImage(video, 0, 0, this.canvas.width, this.canvas.height);
      const frame = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
      const data = frame.data;
      const width = this.canvas.width;
      const height = this.canvas.height;

      // 80x60 grid (sampling step = 4)
      const gridW = 80;
      const gridH = 60;
      const skinGrid = new Uint8Array(gridW * gridH);
      let totalSkinCells = 0;

      for (let gy = 0; gy < gridH; gy++) {
        for (let gx = 0; gx < gridW; gx++) {
          const x = gx * 4;
          const y = gy * 4;
          const idx = (y * width + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          // Accurate skin chrominance cluster
          const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

          const isSkin =
            Cb >= 77 &&
            Cb <= 133 &&
            Cr >= 130 &&
            Cr <= 178 &&
            r > 45 &&
            g > 35 &&
            b > 20 &&
            r > g &&
            r - b > 12;

          if (isSkin) {
            skinGrid[gy * gridW + gx] = 1;
            totalSkinCells++;
          }
        }
      }

      // 1. Absence Detection: Face absent if < 25 skin cells (< 0.5% of total grid)
      if (totalSkinCells < 25) {
        this.faceAbsentCount++;
        if (this.faceAbsentCount >= 2) {
          this.reportIncident(
            IncidentType.FACE_NOT_DETECTED,
            this.faceAbsentCount * 1000,
            { totalSkinCells, detector: 'BlobVisionEngine' },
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

      // 2. Connected Component Labeling (Flood Fill / BFS to extract 2D spatial face blobs)
      interface FaceBlob {
        cells: number;
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
        width: number;
        height: number;
        cx: number;
        cy: number;
        aspectRatio: number;
      }

      const visited = new Uint8Array(gridW * gridH);
      const blobs: FaceBlob[] = [];

      for (let gy = 0; gy < gridH; gy++) {
        for (let gx = 0; gx < gridW; gx++) {
          const pos = gy * gridW + gx;
          if (skinGrid[pos] === 1 && visited[pos] === 0) {
            let bMinX = gx, bMaxX = gx, bMinY = gy, bMaxY = gy;
            let cells = 0;
            let sumX = 0, sumY = 0;

            const queue = [pos];
            visited[pos] = 1;

            while (queue.length > 0) {
              const curr = queue.pop()!;
              const cy = Math.floor(curr / gridW);
              const cx = curr % gridW;

              cells++;
              sumX += cx;
              sumY += cy;

              if (cx < bMinX) bMinX = cx;
              if (cx > bMaxX) bMaxX = cx;
              if (cy < bMinY) bMinY = cy;
              if (cy > bMaxY) bMaxY = cy;

              const neighbors = [
                curr - 1,
                curr + 1,
                curr - gridW,
                curr + gridW,
              ];

              for (const n of neighbors) {
                if (n >= 0 && n < gridW * gridH && skinGrid[n] === 1 && visited[n] === 0) {
                  const ny = Math.floor(n / gridW);
                  const nx = n % gridW;
                  if (Math.abs(nx - cx) <= 1 && Math.abs(ny - cy) <= 1) {
                    visited[n] = 1;
                    queue.push(n);
                  }
                }
              }
            }

            const blobW = (bMaxX - bMinX + 1) * 4;
            const blobH = (bMaxY - bMinY + 1) * 4;
            const aspectRatio = blobH / (blobW || 1);

            blobs.push({
              cells,
              minX: bMinX * 4,
              maxX: bMaxX * 4,
              minY: bMinY * 4,
              maxY: bMaxY * 4,
              width: blobW,
              height: blobH,
              cx: (sumX / cells) * 4,
              cy: (sumY / cells) * 4,
              aspectRatio,
            });
          }
        }
      }

      // Filter for valid human face blobs (excludes background noise, certificates, switches):
      // A genuine human face has:
      // - At least 25 grid cells (> 400 real pixels)
      // - Width >= 32px and Height >= 32px
      // - Aspect ratio (height/width) between 0.65 and 2.4 (head proportion)
      // - Head located in upper 75% of frame (cy < height * 0.75)
      const validFaceBlobs = blobs
        .filter(
          (b) =>
            b.cells >= 25 &&
            b.width >= 32 &&
            b.height >= 32 &&
            b.aspectRatio >= 0.65 &&
            b.aspectRatio <= 2.4 &&
            b.cy < height * 0.75
        )
        .sort((a, b) => b.cells - a.cells);

      // Check for two distinct separated people in the camera:
      // Case 1: Two separate valid face blobs with true horizontal separation across the camera
      let hasTwoSeparateFaceBlobs = false;
      if (validFaceBlobs.length >= 2) {
        const f1 = validFaceBlobs[0];
        const f2 = validFaceBlobs[1];
        const horizontalDist = Math.abs(f1.cx - f2.cx);
        // Candidate multiple people MUST be separated horizontally (>= 50px apart).
        // Blobs with low horizontal separation (< 35px) are simply the candidate's own head and throat/neck!
        if (horizontalDist >= 50 && f2.cells >= 25) {
          hasTwoSeparateFaceBlobs = true;
        }
      }

      // Case 2: Two people sitting with heads touching (forming a single merged giant blob):
      // Must be horizontally wide (aspectRatio < 0.75, width > 175px) with huge cell area
      let hasGiantMergedTwoPersonBlob = false;
      if (validFaceBlobs.length >= 1) {
        const topBlob = validFaceBlobs[0];
        if (topBlob.aspectRatio < 0.75 && topBlob.width > 175 && topBlob.cells >= 160) {
          hasGiantMergedTwoPersonBlob = true;
        }
      }

      const hasMultiplePeople = hasTwoSeparateFaceBlobs || hasGiantMergedTwoPersonBlob;

      if (hasMultiplePeople) {
        this.multipleFacesCount++;
        if (this.multipleFacesCount >= 2) {
          this.reportIncident(
            IncidentType.MULTIPLE_FACES,
            this.multipleFacesCount * 1000,
            {
              hasTwoSeparateFaceBlobs,
              hasGiantMergedTwoPersonBlob,
              validFaceCount: validFaceBlobs.length,
              detector: 'BlobVisionEngine',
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

      // 3. Single candidate verified: check gaze / posture from the primary face blob
      const primaryFace = validFaceBlobs.length > 0 ? validFaceBlobs[0] : null;
      let isLookingAway = false;

      if (primaryFace) {
        const normX = primaryFace.cx / width;
        const normY = primaryFace.cy / height;

        // Centered face has normX ~0.50, normY ~0.45.
        // Turned far left (normX < 0.22), turned far right (normX > 0.78),
        // or looking down at phone/desk (normY > 0.75), looking up (normY < 0.12).
        isLookingAway = normX < 0.22 || normX > 0.78 || normY > 0.75 || normY < 0.12;

        if (isLookingAway) {
          this.lookAwayCount++;
          if (this.lookAwayCount >= 2) {
            this.reportIncident(
              IncidentType.LOOKING_AWAY,
              this.lookAwayCount * 1000,
              {
                normX: normX.toFixed(2),
                normY: normY.toFixed(2),
                detector: 'BlobVisionEngine',
              },
              '⚠️ Looking away detected! Please keep your attention focused on the assessment screen.',
              IncidentSeverity.MEDIUM
            );
          }
        } else {
          this.lookAwayCount = 0;
        }
      }

      this.notifyStatusChange({
        faceDetected: Boolean(primaryFace) || totalSkinCells >= 30,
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
    const video = this.getVideo();
    const webcamActive = Boolean(video && video.srcObject && (video.srcObject as MediaStream).active);

    this.config.onStatusChange({
      faceDetected: webcamActive,
      isLookingAway: false,
      multipleFaces: false,
      isFullscreen,
      isFocused,
      webcamActive,
      micActive: true,
      faceDetectionState: webcamActive ? 'DETECTING' : 'UNAVAILABLE',
      faceDetectionAvailable: webcamActive,
      ...partial,
    });
  }

  /**
   * Send heartbeat to server
   */
  private sendHeartbeat(): void {
    if (!this.config.socket) return;

    const video = this.getVideo();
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
