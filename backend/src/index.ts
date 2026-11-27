import http from 'http';
import express from 'express';
import compression from 'compression';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { ENV } from './config/env';
import { rateLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';
import { helmetConfig, getCorsMiddleware, sanitizeInputs } from './middleware/security';
import authRoutes from './routes/auth.routes';
import assessmentRoutes from './routes/assessment.routes';
import invitationRoutes from './routes/invitation.routes';
import candidateRoutes from './routes/candidate.routes';
import analyticsRoutes from './routes/analytics.routes';
import { questionRoutes } from './routes/question.routes';
import interviewRoutes from './routes/interview.routes';
import { roundOrchestrationRoutes } from './routes/roundOrchestration.routes';
import proctoringRoutes from './routes/proctoring.routes';
import { evaluationRoutes } from './routes/evaluation.routes';
import healthRoutes from './routes/health.routes';
import { setupInterviewSocket } from './socket/interviewSocket';
import { seedDatabase } from './database/seed';
import { proctoringRetentionService } from './services/proctoringRetention.service';
import { assertValidProductionEnv } from './config/envValidator';
import { prisma } from './database/prisma';

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
export const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Production Security & Middleware Stack
app.use(helmetConfig);
app.use(getCorsMiddleware());
app.use(compression());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));
app.use(sanitizeInputs);
app.use(rateLimiter);

// Serve public uploads directory, strictly forbidding unauthenticated direct access to proctoring evidence and candidate audio recordings
app.use(
  '/uploads',
  (req, res, next) => {
    if (req.path.startsWith('/proctoring') || req.path.startsWith('/audio')) {
      res.status(403).json({
        success: false,
        error: 'Direct public access to candidate interview evidence (proctoring/audio) is forbidden. Use authenticated evidence endpoint.',
      });
      return;
    }
    next();
  },
  express.static(path.resolve(process.cwd(), 'uploads'))
);

// Mount Health, Liveness & Readiness Probes
app.use('/api/v1/health', healthRoutes);

// Mount Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/assessments', assessmentRoutes);
app.use('/api/v1/invitations', invitationRoutes);
app.use('/api/v1/candidates', candidateRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/questions', questionRoutes);
app.use('/api/v1/interviews', interviewRoutes);
app.use('/api/v1/orchestration', roundOrchestrationRoutes);
app.use('/api/v1/proctoring', proctoringRoutes);
app.use('/api/v1/evaluations', evaluationRoutes);

// Centralized Error Handling
app.use(errorHandler);

// Setup Socket.IO interview gateway
setupInterviewSocket(io);

// Socket Connection Handler
io.on('connection', (socket) => {
  console.log(`[Socket.IO] Client connected: ${socket.id}`);

  socket.on('disconnect', () => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
  });
});

// Server listen error handler to prevent unhandled EADDRINUSE during test suite runs
server.on('error', (err: any) => {
  if (err.code === 'EADDRINUSE') {
    return;
  }
  console.error('Fatal Server Socket Error:', err);
});

let retentionInterval: NodeJS.Timeout | null = null;

// Graceful Shutdown & Connection Drain
export async function gracefulShutdown(signal = 'SIGTERM'): Promise<void> {
  console.log(`\n🛑 [Server] Received ${signal}. Commencing graceful shutdown...`);
  if (retentionInterval) {
    clearInterval(retentionInterval);
    retentionInterval = null;
  }

  // 1. Close HTTP server (stop accepting new requests)
  await new Promise<void>((resolve) => {
    if (server.listening) {
      server.close(() => {
        console.log('  ✅ [Server] HTTP server connections drained and closed.');
        resolve();
      });
    } else {
      resolve();
    }
  });

  // 2. Close Socket.IO server
  await new Promise<void>((resolve) => {
    io.close(() => {
      console.log('  ✅ [Socket.IO] Real-time gateway closed.');
      resolve();
    });
  });

  // 3. Disconnect Prisma
  try {
    await prisma.$disconnect();
    console.log('  ✅ [Prisma] PostgreSQL connections released.');
  } catch (err) {
    console.warn('  ⚠️ [Prisma] Disconnect warning:', err);
  }

  console.log('🏁 [Server] Graceful shutdown completed cleanly.\n');
}

process.on('SIGTERM', () => {
  gracefulShutdown('SIGTERM').then(() => process.exit(0)).catch(() => process.exit(1));
});

process.on('SIGINT', () => {
  gracefulShutdown('SIGINT').then(() => process.exit(0)).catch(() => process.exit(1));
});

// Start Server
async function start() {
  try {
    assertValidProductionEnv();
    await seedDatabase();

    // Run safe proctoring evidence retention cleanup on startup and schedule 24h cron
    try {
      await proctoringRetentionService.cleanupExpiredEvidence();
      retentionInterval = setInterval(() => {
        proctoringRetentionService.cleanupExpiredEvidence().catch((err) => {
          console.error('[ProctoringRetention] Scheduled cleanup error:', err);
        });
      }, 24 * 60 * 60 * 1000);
    } catch (retentionErr) {
      console.warn('[ProctoringRetention] Initial cleanup warning:', retentionErr);
    }

    if (!server.listening) {
      server.listen(ENV.PORT, () => {
        console.log(`====================================================`);
        console.log(`🚀 TALENTO Core Engine Running on Port ${ENV.PORT}`);
        console.log(`   Database:    PostgreSQL 16 (127.0.0.1:5432/talento)`);
        console.log(`   Health:      http://localhost:${ENV.PORT}/api/v1/health`);
        console.log(`   Assessments: http://localhost:${ENV.PORT}/api/v1/assessments`);
        console.log(`   Invitations: http://localhost:${ENV.PORT}/api/v1/invitations`);
        console.log(`====================================================`);
      });
    }
  } catch (err: any) {
    if (err.code === 'EADDRINUSE') {
      return;
    }
    console.error('Fatal Server Initialization Error:', err);
    process.exit(1);
  }
}

// Auto-start only when run directly as the main process, never when imported as a module in tests
const isMain = typeof require !== 'undefined' && require.main === module;
const isDirectCli = process.argv[1] && (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));
const isTestRun = process.env.NODE_ENV === 'test' || (process.argv[1] && process.argv[1].includes('tests'));

if ((isMain || isDirectCli) && !isTestRun) {
  start();
}

export { app, server, start };
