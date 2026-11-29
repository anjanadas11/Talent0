import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL
  ? `${(import.meta.env.VITE_API_URL as string).replace(/\/$/, '')}/api/v1`
  : '/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: inject JWT
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('talento_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: handle static preview SPA rewrites & 401 refresh / logout
api.interceptors.response.use(
  (response) => {
    // If the server returned an HTML document (e.g. <!DOCTYPE html> from SPA fallback rewrite on static hosting like Vercel)
    // when a JSON API response was expected:
    if (
      typeof response.data === 'string' &&
      (response.data.trim().startsWith('<!DOCTYPE') ||
        response.data.trim().startsWith('<html') ||
        response.data.trim().startsWith('<!doctype'))
    ) {
      const error = new AxiosError(
        'Static host SPA rewrite intercepted API route',
        'ERR_STATIC_SPA_REWRITE',
        response.config,
        response.request,
        {
          ...response,
          status: 404,
          statusText: 'Not Found',
          data: { error: 'API route not hosted on static preview' },
        }
      );
      return Promise.reject(error);
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('talento_refresh_token');

      if (refreshToken) {
        try {
          const res = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken });
          const newAccessToken = res.data.data.accessToken;
          localStorage.setItem('talento_token', newAccessToken);

          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          }
          return api(originalRequest);
        } catch {
          localStorage.removeItem('talento_token');
          localStorage.removeItem('talento_refresh_token');
          localStorage.removeItem('talento_user');
          window.location.href = '/login';
        }
      } else {
        localStorage.removeItem('talento_token');
        localStorage.removeItem('talento_user');
      }
    }

    return Promise.reject(error);
  }
);

// Assessment API endpoints
export const assessmentApi = {
  list: (params?: { status?: string; search?: string; page?: number; limit?: number }) =>
    api.get('/assessments', { params }),
  getById: (id: string) => api.get(`/assessments/${id}`),
  createTopic: (data: unknown) => api.post('/assessments/topic', data),
  createResume: (formData: FormData) =>
    api.post('/assessments/resume', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  parseResumeOnly: (formData: FormData) =>
    api.post('/assessments/parse-resume', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  analyzeResumeQuestions: (formData: FormData) =>
    api.post('/assessments/analyze-resume-questions', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  update: (id: string, data: unknown) => api.put(`/assessments/${id}`, data),
  publish: (id: string) => api.post(`/assessments/${id}/publish`),
  updateStatus: (id: string, status: string) => api.post(`/assessments/${id}/status`, { status }),
  updateRounds: (id: string, rounds: unknown) => api.put(`/assessments/${id}/rounds`, { rounds }),
  delete: (id: string) => api.delete(`/assessments/${id}`),
};

// Invitation API endpoints
export const invitationApi = {
  create: (data: {
    assessmentId: string;
    candidateEmail: string;
    candidateFirstName: string;
    candidateLastName: string;
    candidatePhone?: string;
    expiresInDays?: number;
    maxAttempts?: number;
  }) => api.post('/invitations', data),
  listForAssessment: (assessmentId: string) => api.get(`/invitations/assessment/${assessmentId}`),
  revoke: (id: string) => api.post(`/invitations/${id}/revoke`),
  verify: (data: { inviteToken?: string; accessCode?: string }) =>
    api.post('/invitations/verify', data),
};

// Candidate API endpoints
export const candidateApi = {
  list: (params?: { search?: string; page?: number; limit?: number }) =>
    api.get('/candidates', { params }),
  getById: (id: string) => api.get(`/candidates/${id}`),
};

// Analytics API endpoints
export const analyticsApi = {
  getOverview: () => api.get('/analytics/overview'),
};

// Question Bank API endpoints
export const questionApi = {
  list: (params?: {
    assessmentId?: string;
    roundId?: string;
    skill?: string;
    difficulty?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => api.get('/questions', { params }),

  getById: (id: string) => api.get(`/questions/${id}`),

  create: (data: {
    assessmentId: string;
    roundId: string;
    questionText: string;
    topic: string;
    skill: string;
    subtopic?: string;
    difficulty: string;
    questionType: string;
    expectedConcepts: string[];
    evaluationRubric?: { excellent: string; good: string; inadequate: string };
    allowedModes?: string[];
    timeLimitSeconds?: number;
  }) => api.post('/questions', data),

  update: (id: string, data: any) => api.put(`/questions/${id}`, data),

  approve: (id: string) => api.post(`/questions/${id}/approve`),
  reject: (id: string) => api.post(`/questions/${id}/reject`),
  archive: (id: string) => api.post(`/questions/${id}/archive`),

  generateTopicQuestions: (data: {
    assessmentId: string;
    roundId?: string;
    topic: string;
    role: string;
    skills?: string[];
    difficulty?: string;
    count?: number;
    roundType?: string;
  }) => api.post('/questions/generate/topic', data),

  generateResumeQuestions: (data: {
    assessmentId: string;
    roundId?: string;
    resumeText: string;
    jobDescription?: string;
    requiredSkills?: string[];
  }) => api.post('/questions/generate/resume', data),

  generateVariants: (id: string, count = 2) =>
    api.post(`/questions/${id}/variants`, { count }),

  detectDuplicates: (questionText: string, assessmentId?: string) =>
    api.post('/questions/detect-duplicates', { questionText, assessmentId }),
};

// Candidate Interview Session API endpoints
export const interviewApi = {
  recordConsent: (data: {
    candidateId: string;
    invitationId: string;
    policyVersion?: string;
    categoriesDisclosed?: string[];
    accommodationNotes?: string;
  }) => api.post('/interviews/consent', data),

  requestAccommodation: (data: { candidateId: string; invitationId: string; accommodationNotes: string }) =>
    api.post('/interviews/consent/accommodation', data),

  withdrawConsent: (data: { candidateId: string; invitationId: string }) =>
    api.post('/interviews/consent/withdraw', data),

  start: (data: { invitationId?: string; inviteToken?: string; accessCode?: string }) =>
    api.post('/interviews/start', data),

  getSessionState: (sessionId: string) => api.get(`/interviews/session/${sessionId}`),

  autosaveAnswer: (sessionId: string, data: any) =>
    api.post(`/interviews/session/${sessionId}/autosave`, data),

  submitAnswer: (sessionId: string, data: any) =>
    api.post(`/interviews/session/${sessionId}/submit-answer`, data),

  uploadAudio: (sessionId: string, formData: FormData) =>
    api.post(`/interviews/session/${sessionId}/upload-audio`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  transcribeAudio: (sessionId: string, data: { audioUrl?: string; filename?: string }) =>
    api.post(`/interviews/session/${sessionId}/transcribe`, data),

  uploadDrawing: (sessionId: string, data: { imageDataUrl: string; filename?: string }) =>
    api.post(`/interviews/session/${sessionId}/upload-drawing`, data),

  completeRound: (sessionId: string) =>
    api.post(`/interviews/session/${sessionId}/complete`),

  syncTimer: (sessionId: string) =>
    api.get(`/interviews/session/${sessionId}/sync-timer`),
};

// Round Orchestration & Progression API endpoints
export const orchestrationApi = {
  getProgression: (attemptId: string) =>
    api.get(`/orchestration/attempt/${attemptId}/progression`),

  startRound: (attemptId: string, roundId: string) =>
    api.post(`/orchestration/attempt/${attemptId}/start-round`, { roundId }),

  evaluateRound: (sessionId: string, data?: { forceScore?: number; evaluatorNotes?: string }) =>
    api.post(`/orchestration/session/${sessionId}/complete`, data),

  recruiterOverride: (
    attemptId: string,
    roundId: string,
    data: { decision: string; reason: string; adjustedScore?: number }
  ) => api.post(`/orchestration/attempt/${attemptId}/rounds/${roundId}/override`, data),

  getPendingReviews: () =>
    api.get('/orchestration/admin/pending-reviews'),

  getCandidateHistory: (candidateId: string) =>
    api.get(`/orchestration/candidate/${candidateId}/history`),

  checkAndRoute: (data: {
    questionText: string;
    topic: string;
    skill: string;
    difficulty?: string;
    assessmentId?: string;
  }) => api.post('/questions/check-and-route', data),

  getPendingReviewQuestions: (assessmentId?: string) =>
    api.get('/questions/pending-review', { params: { assessmentId } }),

  approveFlaggedQuestion: (id: string) =>
    api.post(`/questions/${id}/flagged-approve`),

  rejectFlaggedQuestion: (id: string) =>
    api.post(`/questions/${id}/flagged-reject`),
};

// Proctoring API endpoints
export const proctoringApi = {
  recordIncident: (
    sessionId: string,
    data: {
      eventType: string;
      durationMs?: number;
      severity?: string;
      metadata?: any;
      evidenceSnapshotBase64?: string;
    }
  ) => api.post(`/proctoring/session/${sessionId}/incident`, data),

  getAttemptTimeline: (attemptId: string) =>
    api.get(`/proctoring/attempt/${attemptId}/timeline`),

  getAttemptSummary: (attemptId: string) =>
    api.get(`/proctoring/attempt/${attemptId}/summary`),

  reviewIncident: (incidentId: string, data: { reviewed: boolean; reviewNotes?: string }) =>
    api.post(`/proctoring/incidents/${incidentId}/review`, data),

  getEvidenceFrameBlob: (incidentId: string) =>
    api.get(`/proctoring/evidence/${incidentId}/frame`, { responseType: 'blob' }),
};

// Candidate AI Evaluation & Intelligence Profile endpoints
export const evaluationApi = {
  evaluateRound: (attemptId: string, roundId: string, data?: { forceRerun?: boolean; provider?: string }) =>
    api.post(`/evaluations/attempt/${attemptId}/round/${roundId}`, data),

  aggregateProfile: (attemptId: string) =>
    api.post(`/evaluations/attempt/${attemptId}/aggregate`),

  getProfile: (attemptId: string) =>
    api.get(`/evaluations/attempt/${attemptId}/profile`),

  getEvidence: (attemptId: string) =>
    api.get(`/evaluations/attempt/${attemptId}/evidence`),

  recordDecision: (attemptId: string, data: { decision: string; justification: string }) =>
    api.post(`/evaluations/attempt/${attemptId}/decision`, data),

  overrideScore: (
    attemptId: string,
    data: { competencyScoreId: string; newScore: number; justification: string }
  ) => api.post(`/evaluations/attempt/${attemptId}/override`, data),

  getDecisionHistory: (attemptId: string) =>
    api.get(`/evaluations/attempt/${attemptId}/decisions`),

  downloadReportPdf: (attemptId: string) =>
    api.get(`/evaluations/attempt/${attemptId}/pdf`, { responseType: 'blob' }),
};


