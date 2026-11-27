import { Request, Response } from 'express';
import { z } from 'zod';
import { interviewSessionService } from '../services/interviewSession.service';
import { consentService } from '../services/consent.service';
import { speechService } from '../services/speech.service';
import { sendSuccess, sendError } from '../utils/response';
import fs from 'fs';
import path from 'path';

const startSessionSchema = z.object({
  invitationId: z.string().uuid().optional(),
  inviteToken: z.string().optional(),
  accessCode: z.string().optional(),
  consentGiven: z.boolean().optional(),
  consentPolicyVersion: z.string().optional(),
});

const autosaveSchema = z.object({
  questionId: z.string().uuid(),
  textAnswer: z.string().nullable().optional(),
  codeAnswer: z.string().nullable().optional(),
  selectedLanguage: z.string().nullable().optional(),
  voiceAudioUrl: z.string().nullable().optional(),
  voiceTranscript: z.string().nullable().optional(),
  drawingDataJson: z.any().optional(),
  drawingImageUrl: z.string().nullable().optional(),
  selectedOptions: z.any().optional(),
  numericalAnswer: z.number().nullable().optional(),
  hrDetails: z.any().optional(),
});

// 1. Start or Resume Interview Session
export async function startSession(req: Request, res: Response): Promise<void> {
  const parseResult = startSessionSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  try {
    const result = await interviewSessionService.startOrResumeSession(parseResult.data);
    sendSuccess(res, result, 201);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to start interview session', 400);
  }
}

// 2. Get Live Session State (Questions, Answers, Timer)
export async function getSessionState(req: Request, res: Response): Promise<void> {
  const sessionId = req.params.sessionId as string;
  try {
    const state = await interviewSessionService.getSessionState(sessionId);
    sendSuccess(res, state, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to retrieve session state', 404);
  }
}

// 3. Server-Authoritative Autosave
export async function autosaveAnswer(req: Request, res: Response): Promise<void> {
  const sessionId = req.params.sessionId as string;
  const parseResult = autosaveSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const { questionId, ...payload } = parseResult.data;

  try {
    const saved = await interviewSessionService.autosaveAnswer(sessionId, questionId, payload);
    sendSuccess(res, saved, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to autosave answer', 400);
  }
}

// 4. Submit Answer & Advance
export async function submitAnswer(req: Request, res: Response): Promise<void> {
  const sessionId = req.params.sessionId as string;
  const parseResult = autosaveSchema.safeParse(req.body);
  if (!parseResult.success) {
    sendError(res, 'Validation failed', 422, parseResult.error.format());
    return;
  }

  const { questionId, ...payload } = parseResult.data;

  try {
    const result = await interviewSessionService.submitAnswer(sessionId, questionId, payload);
    sendSuccess(res, result, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to submit answer', 400);
  }
}

// 5. Upload Voice Recording
export async function uploadAudio(req: Request, res: Response): Promise<void> {
  if (!req.file) {
    sendError(res, 'No audio file uploaded', 400);
    return;
  }

  const audioUrl = `/uploads/audio/${req.file.filename}`;
  sendSuccess(res, { audioUrl, filename: req.file.filename }, 201);
}

// 6. Transcribe Audio
export async function transcribeAudio(req: Request, res: Response): Promise<void> {
  const { audioUrl, filename } = req.body;
  const audioFilename = filename || (audioUrl ? path.basename(audioUrl) : null);

  if (!audioFilename) {
    sendError(res, 'audioUrl or filename is required', 400);
    return;
  }

  const filePath = path.resolve(process.cwd(), 'uploads', 'audio', audioFilename);

  try {
    const result = await speechService.transcribeAudio(filePath);
    sendSuccess(res, result, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to transcribe audio', 500);
  }
}

// 7. Upload Whiteboard Drawing Snapshot
export async function uploadDrawing(req: Request, res: Response): Promise<void> {
  const { imageDataUrl, filename } = req.body;

  if (!imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
    sendError(res, 'Invalid image data URL', 400);
    return;
  }

  const drawingsDir = path.resolve(process.cwd(), 'uploads', 'drawings');
  if (!fs.existsSync(drawingsDir)) {
    fs.mkdirSync(drawingsDir, { recursive: true });
  }

  const safeFilename = filename || `drawing-${Date.now()}-${Math.round(Math.random() * 1e6)}.png`;
  const filePath = path.join(drawingsDir, safeFilename);

  // Strip base64 prefix
  const base64Data = imageDataUrl.replace(/^data:image\/\w+;base64,/, '');
  fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));

  const imageUrl = `/uploads/drawings/${safeFilename}`;
  sendSuccess(res, { imageUrl }, 201);
}

// 8. Complete Round
export async function completeRound(req: Request, res: Response): Promise<void> {
  const sessionId = req.params.sessionId as string;
  try {
    const result = await interviewSessionService.completeRound(sessionId);
    sendSuccess(res, result, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to complete round', 400);
  }
}

// 9. Sync Server Clock
export async function syncTimer(req: Request, res: Response): Promise<void> {
  const sessionId = req.params.sessionId as string;
  try {
    const state = await interviewSessionService.getSessionState(sessionId);
    sendSuccess(
      res,
      {
        serverTime: Date.now(),
        expiresAt: state.session.expiresAt,
        remainingSeconds: state.session.remainingSeconds,
        isExpired: state.session.isExpired,
      },
      200
    );
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to sync timer', 400);
  }
}

// 10. Record Candidate Consent
export async function recordConsent(req: Request, res: Response): Promise<void> {
  const { candidateId, invitationId, policyVersion, categoriesDisclosed, status, accommodationNotes } = req.body;
  if (!candidateId || !invitationId) {
    sendError(res, 'candidateId and invitationId are required', 422);
    return;
  }

  try {
    const consent = await consentService.recordConsent({
      candidateId,
      invitationId,
      policyVersion,
      categoriesDisclosed,
      status,
      accommodationNotes,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    sendSuccess(res, consent, 201);
  } catch (err: any) {
    const status = err?.message?.includes('Access denied') ? 403 : 400;
    sendError(res, err?.message || 'Failed to record candidate consent', status);
  }
}

// 11. Request Accessibility Accommodation
export async function requestAccommodation(req: Request, res: Response): Promise<void> {
  const { candidateId, invitationId, accommodationNotes } = req.body;
  if (!candidateId || !invitationId || !accommodationNotes) {
    sendError(res, 'candidateId, invitationId and accommodationNotes are required', 422);
    return;
  }

  try {
    const consent = await consentService.requestAccommodation(candidateId, invitationId, accommodationNotes);
    sendSuccess(res, consent, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to request accommodation', 400);
  }
}

// 12. Withdraw Consent
export async function withdrawConsent(req: Request, res: Response): Promise<void> {
  const { candidateId, invitationId } = req.body;
  if (!candidateId || !invitationId) {
    sendError(res, 'candidateId and invitationId are required', 422);
    return;
  }

  try {
    const consent = await consentService.withdrawConsent(candidateId, invitationId);
    sendSuccess(res, consent, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to withdraw consent', 400);
  }
}

// 13. Get Consent
export async function getConsent(req: Request, res: Response): Promise<void> {
  const invitationId = req.params.invitationId as string;
  const candidateId = req.query.candidateId as string | undefined;

  try {
    const consent = await consentService.getConsent(invitationId, candidateId);
    sendSuccess(res, consent, 200);
  } catch (err: any) {
    sendError(res, err?.message || 'Failed to retrieve consent record', 400);
  }
}

