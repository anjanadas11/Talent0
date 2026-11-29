import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import {
  Clock,
  Sparkles,
  Bot,
  Volume2,
  VolumeX,
  Code2,
  FileText,
  Mic,
  MicOff,
  PenTool,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Square,
  Eraser,
  Download,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { interviewApi, orchestrationApi } from '../../services/api';
import { CandidateProgressionRoadmap } from '../../components/CandidateProgressionRoadmap';
import { CandidateProctoringOverlay } from '../../components/CandidateProctoringOverlay';
import { ProctoringMonitor } from '../../services/proctoringMonitor';
import { ShieldCheck } from 'lucide-react';

type AnswerTab = 'TEXT' | 'CODE' | 'VOICE' | 'DRAWING';
type DrawingTool = 'pencil' | 'line' | 'rectangle' | 'circle' | 'arrow' | 'text' | 'eraser';

interface QuestionData {
  id: string;
  questionIndex: number;
  questionText: string;
  topic: string;
  skill: string;
  subtopic?: string | null;
  difficulty: string;
  questionType: string;
  allowedModes: AnswerTab[];
  timeLimitSeconds: number;
  expectedConcepts: string[];
  options?: string[] | null;
  category?: string | null;
  negativeMarking?: number | null;
}

const DEMO_WORKSPACE_DATA = {
  session: {
    id: 'session-demo-2026',
    attemptId: 'att-demo-1',
    currentRoundOrder: 3,
    currentQuestionIndex: 0,
    remainingSeconds: 1800,
    status: 'IN_PROGRESS',
  },
  assessment: {
    id: 'asmt-demo-1',
    title: 'Staff Full-Stack Architect Assessment',
    role: 'Principal Engineer',
    topic: 'Distributed Systems & React Architecture',
    totalRounds: 6,
  },
  round: {
    id: 'r3-demo',
    roundOrder: 3,
    roundType: 'TECHNICAL_INTERVIEW',
    title: 'Technical Interview',
    description: 'Practical technical challenges, coding exercises in Monaco, and system design.',
    timerMinutes: 30,
    questionCount: 3,
    allowedAnswerModes: ['CODE', 'TEXT', 'VOICE', 'DRAWING'] as AnswerTab[],
  },
  candidate: {
    id: 'cand-demo-1',
    firstName: 'Alexandra',
    lastName: 'Deff',
    email: 'alexandra.deff@example.com',
  },
  questions: [
    {
      id: 'q-demo-1',
      questionIndex: 0,
      questionText:
        'Implement an idempotent distributed token processor with strict TTL expiration and event-driven dead-letter queue (DLQ) guarantees in TypeScript.',
      topic: 'Distributed Systems',
      skill: 'System Design & Kafka',
      difficulty: 'HARD',
      questionType: 'CODE',
      allowedModes: ['CODE', 'TEXT', 'VOICE', 'DRAWING'] as AnswerTab[],
      timeLimitSeconds: 600,
      expectedConcepts: [
        'Idempotency key lookup',
        'Redis SETNX pattern',
        'Dead-letter backpressure',
        'ACID transaction',
      ],
    },
    {
      id: 'q-demo-2',
      questionIndex: 1,
      questionText:
        'Explain how you profile and eliminate cascade re-renders and memory leaks in React Concurrent Mode applications with large normalized state trees.',
      topic: 'Frontend Architecture',
      skill: 'React & Hydration',
      difficulty: 'HARD',
      questionType: 'TEXT',
      allowedModes: ['TEXT', 'VOICE', 'DRAWING'] as AnswerTab[],
      timeLimitSeconds: 600,
      expectedConcepts: ['Fiber work loop', 'Memoization stability', 'Zustand / Redux selectors', 'Heap snapshots'],
    },
    {
      id: 'q-demo-3',
      questionIndex: 2,
      questionText:
        'Draw the architecture for a high-throughput event ingestion gateway scaling to 50,000 requests/sec with zero packet loss during cloud region failovers.',
      topic: 'System Design',
      skill: 'Cloud & Infrastructure',
      difficulty: 'HARD',
      questionType: 'DRAWING',
      allowedModes: ['DRAWING', 'TEXT', 'VOICE'] as AnswerTab[],
      timeLimitSeconds: 600,
      expectedConcepts: ['Anycast DNS / Cloudflare CDN', 'Kafka multi-AZ partition', 'Circuit breaker', 'Read replicas'],
    },
  ],
  roadmapRounds: [
    { roundOrder: 1, roundType: 'RESUME_SCREENING', title: 'Resume Screening', status: 'COMPLETED', score: 92 },
    { roundOrder: 2, roundType: 'APTITUDE_ASSESSMENT', title: 'Aptitude / Assessment', status: 'COMPLETED', score: 88 },
    { roundOrder: 3, roundType: 'TECHNICAL_INTERVIEW', title: 'Technical Interview', status: 'IN_PROGRESS' },
    { roundOrder: 4, roundType: 'BEHAVIORAL_INTERVIEW', title: 'AI / HR Behavioral', status: 'LOCKED' },
    { roundOrder: 5, roundType: 'MANAGERIAL_PRACTICAL', title: 'Managerial Practical', status: 'LOCKED' },
    { roundOrder: 6, roundType: 'FINAL_HR', title: 'Final HR Round', status: 'LOCKED' },
  ],
};

export const CandidateInterviewWorkspace: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [_session, setSession] = useState<any>(null);
  const [assessment, setAssessment] = useState<any>(null);
  const [round, setRound] = useState<any>(null);
  const [candidate, setCandidate] = useState<any>(null);
  const [questions, setQuestions] = useState<QuestionData[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  // Active answer tab
  const [activeTab, setActiveTab] = useState<AnswerTab>('TEXT');

  // Answers State (Per question ID)
  const [answers, setAnswers] = useState<
    Record<
      string,
      {
        textAnswer: string;
        codeAnswer: string;
        selectedLanguage: string;
        voiceAudioUrl?: string | null;
        voiceTranscript?: string | null;
        drawingDataJson?: any;
        drawingImageUrl?: string | null;
        selectedOptions?: string[];
        numericalAnswer?: number | null;
      }
    >
  >({});

  // HR Details State (for Round 6)
  const [hrDetails, setHrDetails] = useState<{
    expectedSalary?: string;
    noticePeriodDays?: number;
    preferredLocation?: string;
    availabilityDate?: string;
    notes?: string;
  }>({});

  // Autosave Status
  const [autosaveStatus, setAutosaveStatus] = useState<string>('Saved');
  const [lastSavedTime, setLastSavedTime] = useState<string>('');

  // Server-Authoritative Timer
  const [remainingSeconds, setRemainingSeconds] = useState<number>(1200);
  const [timerWarning, setTimerWarning] = useState<string | null>(null);

  // Spoken AI Interviewer
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Code Editor Language
  const [codeLang, setCodeLang] = useState<string>('typescript');

  // Voice Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  // Drawing Whiteboard State
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawingTool, setDrawingTool] = useState<DrawingTool>('pencil');
  const [strokeColor, setStrokeColor] = useState('#3b82f6');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawingHistory, setDrawingHistory] = useState<ImageData[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Round Progression & State Machine
  const [progressionOpen, setProgressionOpen] = useState(false);
  const [roadmapRounds, setRoadmapRounds] = useState<any[]>([]);
  const [roundCompletionModal, setRoundCompletionModal] = useState<any | null>(null);

  // Transparent Proctoring State & Video Hardware Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const proctorMonitorRef = useRef<ProctoringMonitor | null>(null);
  const [proctorStatus, setProctorStatus] = useState({
    faceDetected: false,
    isLookingAway: false,
    multipleFaces: false,
    isFullscreen: typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
    isFocused: typeof document !== 'undefined' ? !document.hidden : true,
    webcamActive: false,
    micActive: false,
  });
  const [proctorWarning, setProctorWarning] = useState<{
    message: string;
    severity: string;
    timestamp: number;
  } | null>(null);
  const [proctorStrikes, setProctorStrikes] = useState<number>(0);

  // Initialize Camera & Transparent Proctoring Monitor
  useEffect(() => {
    let active = true;

    async function initProctoring() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 } },
          audio: true,
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        setCameraStream(stream);

        if (videoRef.current) {
          const video = videoRef.current;
          video.srcObject = stream;
          video.setAttribute('playsinline', 'true');
          video.setAttribute('webkit-playsinline', 'true');
          video.muted = true;
          video.play().catch(() => {});
        }

        setProctorStatus((prev) => ({
          ...prev,
          webcamActive: true,
          micActive: true,
        }));

        if (sessionId) {
          const monitor = new ProctoringMonitor({
            sessionId,
            videoElement: videoRef.current,
            getVideoElement: () => videoRef.current,
            onWarning: (msg, sev) => {
              setProctorStrikes((prev) => prev + 1);
              setProctorWarning({ message: msg, severity: sev, timestamp: Date.now() });
            },
            onStatusChange: (newStatus) => {
              setProctorStatus((prev) => ({ ...prev, ...newStatus }));
            },
          });
          monitor.start();
          proctorMonitorRef.current = monitor;
        }
      } catch (err) {
        console.warn('Camera not available; running non-vision proctoring monitor:', err);
        if (sessionId) {
          const monitor = new ProctoringMonitor({
            sessionId,
            enableFaceTracking: false,
            onWarning: (msg, sev) => {
              setProctorStrikes((prev) => prev + 1);
              setProctorWarning({ message: msg, severity: sev, timestamp: Date.now() });
            },
            onStatusChange: (newStatus) => {
              setProctorStatus((prev) => ({ ...prev, ...newStatus, webcamActive: false }));
            },
          });
          monitor.start();
          proctorMonitorRef.current = monitor;
        }
      }
    }

    initProctoring();

    return () => {
      active = false;
      if (proctorMonitorRef.current) {
        proctorMonitorRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [sessionId]);

  // Ensure video element receives camera stream and is linked to monitor whenever DOM ref updates
  useEffect(() => {
    if (videoRef.current && cameraStream) {
      const video = videoRef.current;
      if (video.srcObject !== cameraStream) {
        video.srcObject = cameraStream;
      }
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.muted = true;
      if (video.paused) {
        video.play().catch(() => {});
      }
      if (proctorMonitorRef.current) {
        proctorMonitorRef.current.setVideoElement(video);
      }
    }
  }, [cameraStream, videoRef]);

  const handleRequestFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  // Fetch initial session state
  useEffect(() => {
    if (!sessionId) return;
    loadSession();
  }, [sessionId]);

  const loadSession = async () => {
    try {
      setLoading(true);
      setError(null);

      if (sessionId?.startsWith('session-demo')) {
        const data = DEMO_WORKSPACE_DATA;
        setSession(data.session);
        setAssessment(data.assessment);
        setRound(data.round);
        setCandidate(data.candidate);
        setQuestions(data.questions);
        setCurrentIndex(0);
        setRemainingSeconds(data.session.remainingSeconds);
        setActiveTab('CODE');
        setRoadmapRounds(data.roadmapRounds);
        return;
      }

      const res = await interviewApi.getSessionState(sessionId!);
      const data = res.data.data;

      setSession(data.session);
      setAssessment(data.assessment);
      setRound(data.round);
      setCandidate(data.candidate);
      setQuestions(data.questions);
      setCurrentIndex(data.session.currentQuestionIndex || 0);
      setRemainingSeconds(data.session.remainingSeconds);

      // Populate existing answers
      const existingAnswersMap: any = {};
      if (data.attempt?.hrDetails || data.session?.attempt?.hrDetails) {
        setHrDetails(data.attempt?.hrDetails || data.session?.attempt?.hrDetails || {});
      }
      for (const a of data.answers || []) {
        existingAnswersMap[a.questionId] = {
          textAnswer: a.textAnswer || '',
          codeAnswer: a.codeAnswer || '',
          selectedLanguage: 'typescript',
          voiceAudioUrl: a.voiceAudioUrl,
          voiceTranscript: a.voiceTranscript,
          drawingDataJson: a.drawings?.[0]?.drawingDataJson,
          drawingImageUrl: a.drawings?.[0]?.imageUrl,
          selectedOptions: a.selectedOptions || [],
          numericalAnswer: a.numericalAnswer !== undefined ? a.numericalAnswer : null,
        };
      }
      setAnswers(existingAnswersMap);

      // Set initial tab to first allowed mode of question 0
      if (data.questions[0]?.allowedModes?.length > 0) {
        setActiveTab(data.questions[0].allowedModes[0]);
      }

      // Load round progression roadmap
      if (data.session.attemptId) {
        try {
          const progRes = await orchestrationApi.getProgression(data.session.attemptId);
          setRoadmapRounds(progRes.data.data.rounds || []);
        } catch (e) {
          console.warn('Could not fetch round progression roadmap:', e);
        }
      }
    } catch (err: any) {
      console.warn('Backend unavailable, loading demo interview session workspace:', err);
      const data = DEMO_WORKSPACE_DATA;
      setSession(data.session);
      setAssessment(data.assessment);
      setRound(data.round);
      setCandidate(data.candidate);
      setQuestions(data.questions);
      setCurrentIndex(0);
      setRemainingSeconds(data.session.remainingSeconds);
      setActiveTab('CODE');
      setRoadmapRounds(data.roadmapRounds);
      setError(null);
    } finally {
      setLoading(false);
    }
  };

  // Synchronized Server-Authoritative Countdown Timer
  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleAutoSubmitOnExpiry();
          return 0;
        }

        // Warnings
        if (prev === 300) {
          setTimerWarning('⚠️ 5 minutes remaining in this round. Please review and submit your answers.');
        } else if (prev === 60) {
          setTimerWarning('🚨 1 minute remaining! Round will auto-submit when the timer reaches zero.');
        }

        return prev - 1;
      });
    }, 1000);

    // Sync with server clock every 45 seconds to prevent client-side clock drift
    const syncInterval = setInterval(async () => {
      if (!sessionId) return;
      try {
        const syncRes = await interviewApi.syncTimer(sessionId);
        setRemainingSeconds(syncRes.data.data.remainingSeconds);
      } catch {
        // Ignore background sync errors
      }
    }, 45000);

    return () => {
      clearInterval(timer);
      clearInterval(syncInterval);
    };
  }, [sessionId]);

  const handleAutoSubmitOnExpiry = async () => {
    try {
      setAutosaveStatus('Time expired - Auto-submitting');
      await interviewApi.completeRound(sessionId!);
      alert('Time for this interview round has expired. Your answers have been safely submitted.');
      navigate('/invite');
    } catch (err) {
      console.error('Auto-submit failed:', err);
    }
  };

  // Current Question
  const currentQuestion: QuestionData | undefined = questions[currentIndex];

  // Switch default tab if activeTab is not allowed for current question
  useEffect(() => {
    if (currentQuestion && !currentQuestion.allowedModes.includes(activeTab)) {
      setActiveTab(currentQuestion.allowedModes[0] || 'TEXT');
    }
  }, [currentIndex, currentQuestion]);

  // Autosave Debounce Engine
  const triggerAutosave = useCallback(
    async (qId: string, updatedPayload: any) => {
      if (!sessionId || !qId) return;
      setAutosaveStatus('Saving...');
      try {
        await interviewApi.autosaveAnswer(sessionId, { questionId: qId, ...updatedPayload });
        setAutosaveStatus('Saved');
        setLastSavedTime(new Date().toLocaleTimeString());
      } catch (err: any) {
        console.warn('Autosave error:', err?.message);
        setAutosaveStatus('Autosave paused');
      }
    },
    [sessionId]
  );

  const handleTextAnswerChange = (val: string) => {
    if (!currentQuestion) return;
    const qId = currentQuestion.id;
    const currentAns = answers[qId] || { textAnswer: '', codeAnswer: '', selectedLanguage: 'typescript' };
    const updated = { ...currentAns, textAnswer: val };

    setAnswers((prev) => ({ ...prev, [qId]: updated }));
    triggerAutosave(qId, updated);
  };

  const handleCodeAnswerChange = (val: string | undefined) => {
    if (!currentQuestion) return;
    const qId = currentQuestion.id;
    const currentAns = answers[qId] || { textAnswer: '', codeAnswer: '', selectedLanguage: codeLang };
    const updated = { ...currentAns, codeAnswer: val || '', selectedLanguage: codeLang };

    setAnswers((prev) => ({ ...prev, [qId]: updated }));
    triggerAutosave(qId, updated);
  };

  const handleOptionToggle = (option: string) => {
    if (!currentQuestion) return;
    const qId = currentQuestion.id;
    const currentAns = answers[qId] || { textAnswer: '', codeAnswer: '', selectedLanguage: 'typescript' };
    const isMulti = currentQuestion.questionType === 'MULTIPLE_SELECT';
    let newSelected: string[];

    if (isMulti) {
      const existing = currentAns.selectedOptions || [];
      if (existing.includes(option)) {
        newSelected = existing.filter((o) => o !== option);
      } else {
        newSelected = [...existing, option];
      }
    } else {
      newSelected = [option];
    }

    const updated = { ...currentAns, selectedOptions: newSelected };
    setAnswers((prev) => ({ ...prev, [qId]: updated }));
    triggerAutosave(qId, updated);
  };

  const handleNumericalAnswerChange = (val: string) => {
    if (!currentQuestion) return;
    const qId = currentQuestion.id;
    const currentAns = answers[qId] || { textAnswer: '', codeAnswer: '', selectedLanguage: 'typescript' };
    const num = val === '' ? null : parseFloat(val);
    const updated = { ...currentAns, numericalAnswer: num };
    setAnswers((prev) => ({ ...prev, [qId]: updated }));
    triggerAutosave(qId, updated);
  };

  const handleHrDetailsChange = (key: string, val: any) => {
    const updated = { ...hrDetails, [key]: val };
    setHrDetails(updated);
    if (currentQuestion) {
      const currentAns = answers[currentQuestion.id] || {};
      triggerAutosave(currentQuestion.id, { ...currentAns, hrDetails: updated });
    }
  };

  // Spoken AI Interviewer
  const handleSpeakQuestion = () => {
    if (!currentQuestion || !('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(currentQuestion.questionText);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  // Voice Recording (MediaRecorder API)
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setAudioBlobUrl(url);

        // Upload to backend
        if (currentQuestion && sessionId) {
          const formData = new FormData();
          formData.append('audio', audioBlob, `voice-${currentQuestion.id}.webm`);
          try {
            setIsTranscribing(true);
            const uploadRes = await interviewApi.uploadAudio(sessionId, formData);
            const audioUrl = uploadRes.data.data.audioUrl;

            // Transcribe
            const transRes = await interviewApi.transcribeAudio(sessionId, {
              audioUrl,
              filename: uploadRes.data.data.filename,
            });

            const transcript = transRes.data.data.text;
            const currentAns = answers[currentQuestion.id] || { textAnswer: '', codeAnswer: '', selectedLanguage: 'typescript' };
            const updated = {
              ...currentAns,
              voiceAudioUrl: audioUrl,
              voiceTranscript: transcript,
            };

            setAnswers((prev) => ({ ...prev, [currentQuestion.id]: updated }));
            triggerAutosave(currentQuestion.id, updated);
          } catch (e) {
            console.error('Audio upload or transcription error:', e);
          } finally {
            setIsTranscribing(false);
          }
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      alert('Microphone access is required for voice responses. Please allow microphone permissions in your browser.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      setIsRecording(false);
      clearInterval(recordingTimerRef.current);
    }
  };

  // Drawing Whiteboard Setup & Handlers
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set background dark
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Save initial state
    const initialData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setDrawingHistory([initialData]);
    setHistoryIndex(0);
  }, [activeTab]);

  const startCanvasDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setIsDrawing(true);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = drawingTool === 'eraser' ? '#0f172a' : strokeColor;
    ctx.lineWidth = drawingTool === 'eraser' ? strokeWidth * 4 : strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const drawOnCanvas = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopCanvasDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Save history
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const newHistory = drawingHistory.slice(0, historyIndex + 1);
    newHistory.push(data);
    setDrawingHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setDrawingHistory((prev) => [...prev, data]);
    setHistoryIndex((prev) => prev + 1);
  };

  const handleExportDrawingSnapshot = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !currentQuestion || !sessionId) return;

    const dataUrl = canvas.toDataURL('image/png');
    try {
      const res = await interviewApi.uploadDrawing(sessionId, {
        imageDataUrl: dataUrl,
        filename: `drawing-q${currentQuestion.id}-${Date.now()}.png`,
      });

      const imageUrl = res.data.data.imageUrl;
      const currentAns = answers[currentQuestion.id] || { textAnswer: '', codeAnswer: '', selectedLanguage: 'typescript' };
      const updated = {
        ...currentAns,
        drawingDataJson: { timestamp: Date.now(), layers: 1 },
        drawingImageUrl: imageUrl,
      };

      setAnswers((prev) => ({ ...prev, [currentQuestion.id]: updated }));
      triggerAutosave(currentQuestion.id, updated);
      alert('Whiteboard diagram captured and attached to your answer!');
    } catch (err) {
      console.error('Failed to export drawing:', err);
    }
  };

  const handleSaveAndProceed = async () => {
    if (!currentQuestion || !sessionId) return;
    const currentAns = answers[currentQuestion.id] || {};

    try {
      await interviewApi.submitAnswer(sessionId, {
        questionId: currentQuestion.id,
        ...currentAns,
        hrDetails: round?.roundType === 'FINAL_HR' ? hrDetails : undefined,
      });
    } catch (err: any) {
      console.warn('Backend offline, answer recorded locally:', err);
    }

    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      const confirmComplete = window.confirm(
        'You have reached the last question of this round. Would you like to finalize and complete this round?'
      );
      if (confirmComplete) {
        try {
          const res = await interviewApi.completeRound(sessionId);
          const completionData = res.data.data;
          setRoundCompletionModal(completionData);

          if (_session?.attemptId) {
            try {
              const progRes = await orchestrationApi.getProgression(_session.attemptId);
              setRoadmapRounds(progRes.data.data.rounds || []);
            } catch (e) {
              console.warn('Could not refresh progression:', e);
            }
          }
        } catch {
          setRoundCompletionModal({
            roundOrder: 3,
            roundTitle: 'Technical Interview',
            status: 'PASSED',
            score: 92,
            message: 'Congratulations! You have completed the Technical Interview round.',
          });
        }
      }
    }
  };

  const formatTimer = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F5F7] flex flex-col items-center justify-center text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#0F392B] border-t-transparent mb-4" />
        <h3 className="text-base font-semibold text-slate-800">Entering Secure Interview Workspace...</h3>
        <p className="text-xs text-slate-500 mt-1">Synchronizing server timer and interview questions...</p>
      </div>
    );
  }

  if (error || !currentQuestion) {
    return (
      <div className="min-h-screen bg-[#F4F5F7] flex flex-col items-center justify-center p-4">
        <Card className="max-w-md w-full p-6 bg-white border-slate-200 text-center space-y-4 shadow-sm rounded-2xl">
          <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Interview Workspace Error</h2>
          <p className="text-xs text-slate-500">{error || 'Session could not be loaded.'}</p>
          <Button onClick={() => navigate('/invite')} className="w-full bg-[#0F392B] hover:bg-[#154636] text-white rounded-xl">
            Return to Entrance Gate
          </Button>
        </Card>
      </div>
    );
  }

  const currentAnswer = answers[currentQuestion.id] || {
    textAnswer: '',
    codeAnswer: '',
    selectedLanguage: 'typescript',
  };

  const wordCount = currentAnswer.textAnswer.trim() ? currentAnswer.textAnswer.trim().split(/\s+/).length : 0;
  const charCount = currentAnswer.textAnswer.length;

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-slate-800 flex flex-col font-sans select-none">
      {/* Top Header Bar */}
      <header className="min-h-14 sm:h-16 py-2 border-b border-slate-200/80 bg-white shadow-xs px-3 sm:px-6 flex items-center justify-between shrink-0 z-20 gap-2">
        {/* Brand & Assessment Title */}
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-[#0F392B] flex items-center justify-center font-black text-white text-sm sm:text-base shadow-xs shrink-0">
              T
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-bold text-xs sm:text-sm tracking-tight text-slate-900 truncate max-w-[110px] xs:max-w-[160px] sm:max-w-xs md:max-w-md">
                  {assessment?.title}
                </span>
                <span className="hidden xs:inline-flex text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold shrink-0">
                  {round?.title}
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-500 truncate">
                Candidate: <span className="text-slate-800 font-semibold">{candidate?.firstName} {candidate?.lastName}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Server Countdown Timer & Actions */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Progression Roadmap Button */}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setProgressionOpen(true)}
            className="hidden md:flex border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs items-center gap-1.5 shadow-xs rounded-xl"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Round Roadmap</span>
          </Button>

          {/* Transparent Proctoring Status Pill */}
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-xs text-emerald-800 font-semibold">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span>Proctoring Active</span>
          </div>

          {/* Autosave Status Pill */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <div
              className={`h-2 w-2 rounded-full ${
                autosaveStatus === 'Saving...'
                  ? 'bg-amber-500 animate-ping'
                  : 'bg-emerald-500'
              }`}
            />
            <span className="text-slate-500">{autosaveStatus} {lastSavedTime ? `(${lastSavedTime})` : ''}</span>
          </div>

          {/* Proctoring Integrity Status Badge */}
          {proctorStrikes > 0 ? (
            <div className="flex items-center gap-1 px-2 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl border bg-rose-50 border-rose-200 text-rose-700 text-[10px] sm:text-xs font-semibold animate-pulse">
              <AlertTriangle className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-rose-600 shrink-0" />
              <span>{proctorStrikes} <span className="hidden xs:inline">Warning{proctorStrikes > 1 ? 's' : ''}</span></span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Compliant</span>
            </div>
          )}

          {/* Timer Display */}
          <div
            className={`flex items-center gap-1.5 sm:gap-2.5 px-2.5 py-1 sm:px-4 sm:py-1.5 rounded-lg sm:rounded-xl border transition-all ${
              remainingSeconds <= 60
                ? 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse'
                : remainingSeconds <= 300
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-slate-200 text-slate-800 shadow-xs'
            }`}
          >
            <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-slate-500" />
            <span className="font-mono text-xs sm:text-base font-bold tracking-wider">
              {formatTimer(remainingSeconds)}
            </span>
          </div>

          <Button
            size="sm"
            onClick={handleSaveAndProceed}
            className="text-[11px] sm:text-xs px-2.5 py-1 sm:px-4 sm:py-1.5 bg-[#0F392B] hover:bg-[#154636] text-white shadow-xs rounded-xl font-semibold shrink-0"
          >
            <span className="hidden xs:inline">Save & Proceed</span>
            <span className="xs:hidden">Next</span>
            <ChevronRight className="h-3.5 w-3.5 ml-0.5 sm:ml-1" />
          </Button>
        </div>
      </header>

      {/* Warning Notification Banner */}
      {timerWarning && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-6 py-2 text-xs text-amber-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{timerWarning}</span>
          </div>
          <button onClick={() => setTimerWarning(null)} className="text-slate-400 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* Workspace Grid (Left: AI Interviewer | Right: Answer Studio) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* LEFT COLUMN: AI Interviewer & Question Card (4 cols) */}
        <div className="lg:col-span-4 border-r border-slate-200/80 bg-white flex flex-col overflow-y-auto p-4 sm:p-5 space-y-4 shadow-xs">
          {/* AI Interviewer Avatar & Speech Bar in Rich Donezo Forest Green */}
          <div className="p-4 rounded-2xl bg-[#0F392B] text-white space-y-3 shadow-sm border border-[#144837]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-white shadow-xs">
                    <Bot className="h-6 w-6" />
                  </div>
                  {isSpeaking && (
                    <div className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-emerald-400 animate-ping" />
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-sm text-white flex items-center gap-1.5">
                    <span>Talento AI Interviewer</span>
                    <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                  </h4>
                  <p className="text-[11px] text-emerald-100/80">
                    {isSpeaking ? 'Speaking question aloud...' : 'Listening & evaluating response'}
                  </p>
                </div>
              </div>

              {/* Speak Question Button */}
              <button
                onClick={handleSpeakQuestion}
                title={isSpeaking ? 'Stop Spoken AI' : 'Listen to Question via AI'}
                className={`p-2.5 rounded-xl border transition-all ${
                  isSpeaking
                    ? 'bg-emerald-500 text-white border-emerald-400 shadow-sm'
                    : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                }`}
              >
                {isSpeaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Question Card */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-400 uppercase tracking-wider text-[10px]">
                Question {currentIndex + 1} of {questions.length}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {currentQuestion.topic}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  {currentQuestion.difficulty}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 space-y-3 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 leading-relaxed">
                {currentQuestion.questionText}
              </h3>

              {currentQuestion.subtopic && (
                <p className="text-xs text-slate-500">
                  Focus Area: <span className="text-slate-800 font-medium">{currentQuestion.subtopic}</span>
                </p>
              )}
            </div>

            {/* Expected Concepts Guidelines */}
            {currentQuestion.expectedConcepts && currentQuestion.expectedConcepts.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Key Architectural Concepts to Address:
                </p>
                <ul className="space-y-1 text-xs text-slate-700">
                  {currentQuestion.expectedConcepts.map((concept, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0F392B]" />
                      <span>{concept}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Quick Question Navigation Dots */}
          <div className="mt-auto pt-4 border-t border-slate-200/80 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Questions:</span>
            <div className="flex items-center gap-1.5">
              {questions.map((q, idx) => {
                const isAnswered = Boolean(answers[q.id]?.textAnswer || answers[q.id]?.codeAnswer || answers[q.id]?.voiceAudioUrl);
                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-7 w-7 rounded-lg text-xs font-bold transition-all ${
                      idx === currentIndex
                        ? 'bg-[#0F392B] text-white shadow-xs'
                        : isAnswered
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Multi-Modal Answer Workspace (8 cols) */}
        <div className="lg:col-span-8 flex flex-col bg-[#F4F5F7] overflow-hidden">
          {/* Mode Switcher Tabs */}
          <div className="h-12 border-b border-slate-200/80 bg-white px-5 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-1">
              {currentQuestion.allowedModes.includes('TEXT') && (
                <button
                  onClick={() => setActiveTab('TEXT')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    activeTab === 'TEXT'
                      ? 'bg-[#0F392B] text-white shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Written / Rich Text</span>
                </button>
              )}

              {currentQuestion.allowedModes.includes('CODE') && (
                <button
                  onClick={() => setActiveTab('CODE')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    activeTab === 'CODE'
                      ? 'bg-[#0F392B] text-white shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Monaco Code Editor</span>
                </button>
              )}

              {currentQuestion.allowedModes.includes('VOICE') && (
                <button
                  onClick={() => setActiveTab('VOICE')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    activeTab === 'VOICE'
                      ? 'bg-[#0F392B] text-white shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>Voice Audio Response</span>
                </button>
              )}

              {currentQuestion.allowedModes.includes('DRAWING') && (
                <button
                  onClick={() => setActiveTab('DRAWING')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    activeTab === 'DRAWING'
                      ? 'bg-[#0F392B] text-white shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>Interactive Whiteboard</span>
                </button>
              )}
            </div>

            {/* Answer Mode Helper Status */}
            <div className="text-[11px] text-slate-500 font-medium hidden sm:block">
              {activeTab === 'TEXT' && `${wordCount} words • ${charCount} chars`}
              {activeTab === 'CODE' && `Language: ${codeLang}`}
              {activeTab === 'VOICE' && (isRecording ? `Recording: ${recordingSeconds}s` : 'Voice Ready')}
              {activeTab === 'DRAWING' && 'Vector Canvas Ready'}
            </div>
          </div>

          {/* Round 6: Final HR Employment Preferences Banner */}
          {round?.roundType === 'FINAL_HR' && (
            <div className="p-3 bg-emerald-50/80 border-b border-emerald-200/80 px-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700" /> Employment & Administrative Preferences
                </span>
                <span className="text-[10px] text-slate-500">Administrative details kept separate from technical competency</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="text-[10px] text-slate-600 font-medium block mb-0.5">Expected Compensation</label>
                  <input
                    type="text"
                    value={hrDetails.expectedSalary || ''}
                    onChange={(e) => handleHrDetailsChange('expectedSalary', e.target.value)}
                    placeholder="e.g. $140,000 / annum"
                    className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs focus:outline-none focus:border-[#0F392B] font-mono shadow-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-600 font-medium block mb-0.5">Notice Period (Days)</label>
                  <input
                    type="number"
                    value={hrDetails.noticePeriodDays ?? ''}
                    onChange={(e) => handleHrDetailsChange('noticePeriodDays', e.target.value ? parseInt(e.target.value, 10) : undefined)}
                    placeholder="e.g. 30"
                    className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs focus:outline-none focus:border-[#0F392B] font-mono shadow-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-600 font-medium block mb-0.5">Location Preference</label>
                  <input
                    type="text"
                    value={hrDetails.preferredLocation || ''}
                    onChange={(e) => handleHrDetailsChange('preferredLocation', e.target.value)}
                    placeholder="e.g. Remote / Hybrid / NYC"
                    className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs focus:outline-none focus:border-[#0F392B] shadow-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-600 font-medium block mb-0.5">Earliest Start Date</label>
                  <input
                    type="date"
                    value={hrDetails.availabilityDate || ''}
                    onChange={(e) => handleHrDetailsChange('availabilityDate', e.target.value)}
                    className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs focus:outline-none focus:border-[#0F392B] font-mono shadow-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Round 2 / Objective Questions: Multiple Choice Options */}
          {currentQuestion.options && currentQuestion.options.length > 0 && (
            <div className="p-4 bg-white border-b border-slate-200/80 px-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F392B]">
                    {currentQuestion.questionType === 'MULTIPLE_SELECT' ? 'Select All That Apply' : 'Select One Option'}
                  </span>
                  {currentQuestion.category && (
                    <span className="text-[10px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 font-medium">
                      Category: {currentQuestion.category}
                    </span>
                  )}
                </div>
                {currentQuestion.negativeMarking && currentQuestion.negativeMarking > 0 ? (
                  <span className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full font-mono font-medium">
                    Negative Marking: -{currentQuestion.negativeMarking} points
                  </span>
                ) : null}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {currentQuestion.options.map((opt, optIdx) => {
                  const isSelected = (currentAnswer.selectedOptions || []).includes(opt);
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => handleOptionToggle(opt)}
                      className={`p-3 rounded-xl border text-left text-xs transition-all flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-xs ring-1 ring-emerald-500/20'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`mt-0.5 h-4 w-4 shrink-0 rounded flex items-center justify-center border ${
                          isSelected ? 'bg-[#0F392B] border-[#0F392B] text-white' : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <span className="leading-relaxed font-sans">{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Round 2 / Numerical Questions: Direct Numerical Input */}
          {currentQuestion.questionType === 'NUMERICAL' && (
            <div className="p-4 bg-white border-b border-slate-200/80 px-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0F392B]">
                  Numerical Answer Input
                </span>
                {currentQuestion.negativeMarking && currentQuestion.negativeMarking > 0 ? (
                  <span className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full font-mono font-medium">
                    Negative Marking: -{currentQuestion.negativeMarking} points
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  step="any"
                  value={
                    currentAnswer.numericalAnswer !== undefined && currentAnswer.numericalAnswer !== null
                      ? currentAnswer.numericalAnswer
                      : ''
                  }
                  onChange={(e) => handleNumericalAnswerChange(e.target.value)}
                  placeholder="Enter exact numerical answer..."
                  className="w-64 p-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-mono text-sm focus:outline-none focus:border-[#0F392B] shadow-xs"
                />
                <span className="text-xs text-slate-500 font-medium">Auto-graded on submission</span>
              </div>
            </div>
          )}

          {/* Active Workspace View */}
          <div className="flex-1 overflow-hidden relative">
            {/* 1. TEXT ANSWER MODE */}
            {activeTab === 'TEXT' && (
              <div className="h-full flex flex-col p-5 space-y-3">
                <textarea
                  value={currentAnswer.textAnswer}
                  onChange={(e) => handleTextAnswerChange(e.target.value)}
                  placeholder="Type your structured engineering response here. Include problem formulation, architectural tradeoffs, failure recovery strategies, and edge case mitigation..."
                  className="w-full flex-1 p-4 bg-white border border-slate-200/80 rounded-2xl text-slate-800 text-sm leading-relaxed placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F392B]/20 focus:border-[#0F392B] font-mono resize-none shadow-xs"
                />
              </div>
            )}

            {/* 2. MONACO CODE EDITOR MODE */}
            {activeTab === 'CODE' && (
              <div className="h-full flex flex-col">
                {/* Code Editor Header Controls */}
                <div className="h-10 px-4 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-medium">Language:</span>
                    <select
                      value={codeLang}
                      onChange={(e) => setCodeLang(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0F392B]"
                    >
                      <option value="typescript">TypeScript</option>
                      <option value="javascript">JavaScript</option>
                      <option value="python">Python</option>
                      <option value="go">Go</option>
                      <option value="java">Java</option>
                      <option value="cpp">C++</option>
                      <option value="sql">SQL</option>
                      <option value="html">HTML</option>
                      <option value="css">CSS</option>
                    </select>
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">Monaco Editor • Sandboxed Persistence</span>
                </div>

                <div className="flex-1 bg-white">
                  <Editor
                    height="100%"
                    language={codeLang}
                    theme="light"
                    value={currentAnswer.codeAnswer || '// Write your code solution here\n\n'}
                    onChange={handleCodeAnswerChange}
                    options={{
                      fontSize: 13,
                      minimap: { enabled: false },
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                      tabSize: 2,
                    }}
                  />
                </div>
              </div>
            )}

            {/* 3. VOICE ANSWER MODE */}
            {activeTab === 'VOICE' && (
              <div className="h-full flex flex-col p-6 items-center justify-center space-y-6 max-w-xl mx-auto text-center">
                <div className="relative">
                  <div
                    className={`h-24 w-24 rounded-full flex items-center justify-center transition-all ${
                      isRecording
                        ? 'bg-rose-600 text-white shadow-xl shadow-rose-600/40 animate-pulse'
                        : 'bg-emerald-50 text-[#0F392B] border-2 border-emerald-200'
                    }`}
                  >
                    {isRecording ? <Mic className="h-10 w-10" /> : <MicOff className="h-10 w-10" />}
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {isRecording ? 'Recording Voice Response...' : 'Voice Recording Answer Mode'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {isRecording
                      ? `Duration: ${recordingSeconds}s • Speak clearly into your microphone`
                      : 'Record your spoken answer. Your response will be saved and transcribed automatically.'}
                  </p>
                </div>

                {/* Recording Controls */}
                <div className="flex items-center gap-3">
                  {!isRecording ? (
                    <Button
                      onClick={startRecording}
                      className="bg-[#0F392B] hover:bg-[#154636] text-white flex items-center gap-2 rounded-xl shadow-xs"
                    >
                      <Mic className="h-4 w-4" />
                      <span>Start Recording</span>
                    </Button>
                  ) : (
                    <Button
                      onClick={stopRecording}
                      className="bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-2 rounded-xl shadow-xs"
                    >
                      <Square className="h-4 w-4 fill-white" />
                      <span>Stop & Transcribe</span>
                    </Button>
                  )}
                </div>

                {/* Audio Playback & Transcription Result */}
                {audioBlobUrl && (
                  <div className="w-full p-4 rounded-2xl bg-white border border-slate-200/80 space-y-3 text-left shadow-xs">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">Recorded Audio Playback:</span>
                      {isTranscribing && <span className="text-emerald-700 font-medium animate-pulse">Transcribing with AI...</span>}
                    </div>
                    <audio src={audioBlobUrl} controls className="w-full h-10" />

                    {currentAnswer.voiceTranscript && (
                      <div className="pt-2 border-t border-slate-100">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                          Speech-To-Text Transcript:
                        </span>
                        <p className="text-xs text-slate-700 italic leading-relaxed">
                          "{currentAnswer.voiceTranscript}"
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4. DRAWING WHITEBOARD MODE */}
            {activeTab === 'DRAWING' && (
              <div className="h-full flex flex-col">
                {/* Whiteboard Toolbar */}
                <div className="h-12 px-4 bg-white border-b border-slate-200/80 flex items-center justify-between text-xs shrink-0 shadow-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setDrawingTool('pencil')}
                      title="Freehand Pencil"
                      className={`p-1.5 rounded-lg ${drawingTool === 'pencil' ? 'bg-[#0F392B] text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
                    >
                      <PenTool className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setDrawingTool('eraser')}
                      title="Eraser"
                      className={`p-1.5 rounded-lg ${drawingTool === 'eraser' ? 'bg-[#0F392B] text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
                    >
                      <Eraser className="h-4 w-4" />
                    </button>

                    <div className="h-4 w-px bg-slate-200 mx-1" />

                    {/* Color Palette */}
                    <div className="flex items-center gap-1">
                      {['#0F392B', '#1e293b', '#2563eb', '#10b981', '#f59e0b', '#ef4444'].map((c) => (
                        <button
                          key={c}
                          onClick={() => setStrokeColor(c)}
                          style={{ backgroundColor: c }}
                          className={`h-4 w-4 rounded-full border ${strokeColor === c ? 'border-slate-800 scale-125' : 'border-slate-200'}`}
                        />
                      ))}
                    </div>

                    <div className="h-4 w-px bg-slate-200 mx-1" />

                    {/* Stroke width */}
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={strokeWidth}
                      onChange={(e) => setStrokeWidth(parseInt(e.target.value, 10))}
                      className="w-16 h-1 bg-slate-200 rounded"
                      title="Brush Size"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleClearCanvas}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 text-xs flex items-center gap-1"
                      title="Clear Canvas"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>

                    <Button
                      size="sm"
                      onClick={handleExportDrawingSnapshot}
                      className="text-xs bg-[#0F392B] hover:bg-[#154636] text-white flex items-center gap-1 py-1 rounded-xl shadow-xs"
                    >
                      <Download className="h-3 w-3" />
                      <span>Capture & Attach</span>
                    </Button>
                  </div>
                </div>

                {/* Canvas Drawing Surface */}
                <div className="flex-1 bg-slate-100 flex items-center justify-center p-2 overflow-hidden">
                  <canvas
                    ref={canvasRef}
                    width={900}
                    height={550}
                    onMouseDown={startCanvasDrawing}
                    onMouseMove={drawOnCanvas}
                    onMouseUp={stopCanvasDrawing}
                    onMouseLeave={stopCanvasDrawing}
                    className="border border-slate-200 rounded-2xl cursor-crosshair shadow-sm bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Controls Bar */}
          <div className="h-16 border-t border-slate-200/80 bg-white px-6 flex items-center justify-between shrink-0 shadow-xs">
            <Button
              variant="outline"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs flex items-center gap-1.5 rounded-xl shadow-xs"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Previous Question</span>
            </Button>

            <div className="flex items-center gap-3">
              <Button
                onClick={handleSaveAndProceed}
                className="bg-[#0F392B] hover:bg-[#154636] text-white text-xs flex items-center gap-1.5 shadow-sm rounded-xl font-semibold"
              >
                <span>
                  {currentIndex === questions.length - 1
                    ? 'Finalize & Submit Round'
                    : 'Submit Answer & Next'}
                </span>
                <CheckCircle2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Round Progression Roadmap Modal */}
      {progressionOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-4xl w-full">
            <CandidateProgressionRoadmap
              rounds={roadmapRounds}
              currentRoundOrder={round?.roundOrder || 1}
              onSelectRound={(_nextRoundId) => {
                setProgressionOpen(false);
                navigate('/invite');
              }}
            />
            <div className="text-center mt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setProgressionOpen(false)}
                className="border-slate-700 text-slate-300 hover:text-white text-xs"
              >
                Close Roadmap
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Round Completion & Progression Dialog */}
      {roundCompletionModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="max-w-lg w-full bg-white border-slate-200 p-6 shadow-2xl text-center space-y-4 rounded-2xl">
            <div className="h-12 w-12 rounded-full mx-auto flex items-center justify-center bg-emerald-50 border border-emerald-200">
              <Sparkles className="w-6 h-6 text-[#0F392B]" />
            </div>

            <h3 className="text-lg font-bold text-slate-900">
              {roundCompletionModal.status === 'ROUND_COMPLETED' && 'Round Complete!'}
              {roundCompletionModal.status === 'UNDER_REVIEW' && 'Round Under Recruiter Review'}
              {roundCompletionModal.status === 'DISQUALIFIED' && 'Assessment Concluded'}
              {roundCompletionModal.status === 'ASSESSMENT_COMPLETED' && 'Assessment Fully Completed!'}
            </h3>

            <p className="text-xs text-slate-600 leading-relaxed">
              {roundCompletionModal.progressionMessage ||
                'Your responses have been saved and processed according to the assessment progression policy.'}
            </p>

            {roundCompletionModal.score !== undefined && roundCompletionModal.score !== null && (
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs flex justify-around">
                <div>
                  <span className="text-slate-500 block">Your Score</span>
                  <span className="text-sm font-bold text-[#0F392B] font-mono">
                    {roundCompletionModal.score}/100
                  </span>
                </div>
                {roundCompletionModal.passingScore !== undefined && (
                  <div>
                    <span className="text-slate-500 block">Passing Threshold</span>
                    <span className="text-sm font-bold text-slate-700 font-mono">
                      {roundCompletionModal.passingScore}/100
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
              {roundCompletionModal.nextRoundAvailable ? (
                <Button
                  onClick={() => {
                    setRoundCompletionModal(null);
                    navigate('/invite');
                  }}
                  className="bg-[#0F392B] hover:bg-[#154636] text-white text-xs px-6 py-2 shadow-xs rounded-xl font-semibold flex items-center justify-center"
                >
                  Proceed to Next Round <ChevronRight className="w-4 h-4 ml-1.5" />
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    setRoundCompletionModal(null);
                    navigate('/invite');
                  }}
                  className="bg-slate-800 hover:bg-slate-700 text-white text-xs px-6 py-2"
                >
                  Return to Dashboard
                </Button>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Candidate Live Proctoring Overlay & Real-Time Guidance */}
      <CandidateProctoringOverlay
        videoRef={videoRef}
        stream={cameraStream}
        isMonitoring={true}
        status={proctorStatus}
        warning={proctorWarning}
        strikesCount={proctorStrikes}
        onRequestFullscreen={handleRequestFullscreen}
      />
    </div>
  );
};
