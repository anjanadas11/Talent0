import { Server, Socket } from 'socket.io';
import { interviewSessionService } from '../services/interviewSession.service';
import { proctoringService } from '../services/proctoring.service';
import { verifyAccessToken, JwtPayload } from '../utils/jwt';
import { prisma } from '../database/prisma';
import { IncidentType, UserRole } from '@talento/shared';

export function setupInterviewSocket(io: Server): void {
  // 1. Authenticate all incoming Socket.IO connections
  io.use((socket: Socket, next) => {
    const rawToken =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization?.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.split(' ')[1]
        : socket.handshake.headers?.authorization);

    if (!rawToken) {
      return next(new Error('Authentication error: Missing token in socket handshake'));
    }

    try {
      const payload = verifyAccessToken(rawToken);
      socket.data.user = payload;
      next();
    } catch {
      return next(new Error('Authentication error: Invalid or expired access token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user: JwtPayload = socket.data.user;

    // Join Interview Room with Session Ownership and Organization Isolation Verification
    socket.on('join_interview_room', async (data: { sessionId: string }) => {
      const { sessionId } = data;
      if (!sessionId) {
        socket.emit('session_error', { message: 'sessionId is required to join interview room' });
        return;
      }

      try {
        const session = await prisma.interviewSession.findUnique({
          where: { id: sessionId },
          include: {
            attempt: {
              include: { candidate: true, assessment: true },
            },
          },
        });

        if (!session) {
          socket.emit('session_error', { message: 'Session not found' });
          return;
        }

        // Ownership enforcement
        if (user.role === UserRole.CANDIDATE) {
          if (session.attempt.candidate.email.toLowerCase() !== user.email.toLowerCase()) {
            socket.emit('session_error', { message: 'Access denied: You cannot join another candidate room' });
            return;
          }
        } else if (user.role === UserRole.RECRUITER || user.role === UserRole.ADMIN) {
          if (session.attempt.assessment.organizationId !== user.organizationId) {
            socket.emit('session_error', { message: 'Access denied: Session belongs to another organization' });
            return;
          }
        }

        const roomName = `session:${sessionId}`;
        socket.join(roomName);
        console.log(`[Socket.IO] Authenticated client ${socket.id} (${user.email}, ${user.role}) joined ${roomName}`);

        const state = await interviewSessionService.getSessionState(sessionId);
        socket.emit('session_synced', {
          serverTime: Date.now(),
          expiresAt: state.session.expiresAt,
          remainingSeconds: state.session.remainingSeconds,
          isExpired: state.session.isExpired,
          currentQuestionIndex: state.session.currentQuestionIndex,
        });
      } catch (err: any) {
        socket.emit('session_error', { message: err?.message || 'Failed to sync session state' });
      }
    });

    // Leave Interview Room
    socket.on('leave_interview_room', (data: { sessionId: string }) => {
      const { sessionId } = data;
      if (sessionId) {
        socket.leave(`session:${sessionId}`);
      }
    });

    // Client Real-time Autosave Ping
    socket.on(
      'client_autosave',
      async (data: {
        sessionId: string;
        questionId: string;
        textAnswer?: string;
        codeAnswer?: string;
        drawingDataJson?: any;
      }) => {
        const { sessionId, questionId, ...payload } = data;
        if (!sessionId || !questionId) return;

        try {
          const saved = await interviewSessionService.autosaveAnswer(sessionId, questionId, payload);
          socket.emit('autosave_ack', {
            success: true,
            autoSavedAt: saved.autoSavedAt,
            questionId,
          });
        } catch (err: any) {
          socket.emit('autosave_error', {
            success: false,
            message: err?.message || 'Autosave failed',
          });
        }
      }
    );

    // Timer Sync Request
    socket.on('request_timer_sync', async (data: { sessionId: string }) => {
      const { sessionId } = data;
      if (!sessionId) return;

      try {
        const state = await interviewSessionService.getSessionState(sessionId);
        socket.emit('timer_sync_ack', {
          serverTime: Date.now(),
          remainingSeconds: state.session.remainingSeconds,
          isExpired: state.session.isExpired,
        });

        if (state.session.isExpired) {
          io.to(`session:${sessionId}`).emit('session_expired', {
            message: 'Interview round time has expired. All answers are locked and submitted.',
          });
        }
      } catch {
        // Silent error
      }
    });

    // Real-time Proctoring Heartbeat
    socket.on('proctoring_heartbeat', (data: { sessionId: string; webcamActive: boolean; micActive: boolean; isFullscreen: boolean; isFocused: boolean }) => {
      const { sessionId, ...status } = data;
      if (!sessionId) return;
      socket.to(`session:${sessionId}`).emit('proctoring_peer_status', status);
    });

    // Real-time Proctoring Incident transmission via WebSocket
    socket.on(
      'proctoring_incident_ping',
      async (data: {
        sessionId: string;
        eventType: IncidentType;
        durationMs?: number;
        clientTimestamp?: number | string;
        idempotencyKey?: string;
        metadata?: any;
      }) => {
        const { sessionId, eventType, durationMs, clientTimestamp, idempotencyKey, metadata } = data;
        if (!sessionId || !eventType) {
          socket.emit('proctoring_error', { message: 'sessionId and eventType are required' });
          return;
        }

        // Validate duration bounds (reject negative or non-finite values)
        if (durationMs !== undefined) {
          if (typeof durationMs !== 'number' || durationMs < 0 || !Number.isFinite(durationMs)) {
            socket.emit('proctoring_error', { message: 'Invalid durationMs: Duration must be a non-negative finite number' });
            return;
          }
          if (durationMs > 14400000) {
            socket.emit('proctoring_error', { message: 'Invalid durationMs: Duration exceeds allowable threshold' });
            return;
          }
        }

        try {
          const recorded = await proctoringService.recordIncident({
            sessionId,
            eventType,
            durationMs,
            clientTimestamp,
            idempotencyKey,
            metadata,
            requestUser: {
              email: user.email,
              role: user.role,
              userId: user.userId,
              organizationId: user.organizationId || undefined,
            },
          });

          socket.emit('proctoring_ack', {
            success: true,
            incidentId: recorded.event.id,
            integrityScore: recorded.integrityScore,
            warningMessage: recorded.warningMessage,
            idempotent: (recorded as any).idempotent || false,
          });
        } catch (err: any) {
          socket.emit('proctoring_error', { message: err?.message || 'Failed to process incident' });
        }
      }
    );
  });
}
