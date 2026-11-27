import { Router } from 'express';
import {
  startSession,
  getSessionState,
  autosaveAnswer,
  submitAnswer,
  uploadAudio,
  transcribeAudio,
  uploadDrawing,
  completeRound,
  syncTimer,
  recordConsent,
  requestAccommodation,
  withdrawConsent,
  getConsent,
} from '../controllers/interview.controller';
import { uploadAudio as uploadAudioMiddleware } from '../middleware/upload.middleware';

const router = Router();

// Persistent Candidate Consent & Accommodations
router.post('/consent', recordConsent);
router.post('/consent/accommodation', requestAccommodation);
router.post('/consent/withdraw', withdrawConsent);
router.get('/invitation/:invitationId/consent', getConsent);

// Public Candidate Entrance via Invitation (Validation handled inside service)
router.post('/start', startSession);

// Session State and Controls
router.get('/session/:sessionId', getSessionState);
router.post('/session/:sessionId/autosave', autosaveAnswer);
router.post('/session/:sessionId/submit-answer', submitAnswer);
router.post('/session/:sessionId/upload-drawing', uploadDrawing);
router.post('/session/:sessionId/complete', completeRound);
router.get('/session/:sessionId/sync-timer', syncTimer);

// Audio voice recording & transcription
router.post('/session/:sessionId/upload-audio', uploadAudioMiddleware.single('audio'), uploadAudio);
router.post('/session/:sessionId/transcribe', transcribeAudio);

export default router;
