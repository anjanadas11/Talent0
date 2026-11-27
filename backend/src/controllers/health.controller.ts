/**
 * TALENTO - Production Health, Liveness & Readiness Controller
 * Supports orchestration platforms (Kubernetes, AWS ECS, Docker Compose) with enterprise probes.
 */

import { Request, Response } from 'express';
import { prisma } from '../database/prisma';
import fs from 'fs';
import path from 'path';

export class HealthController {
  /**
   * 1. Overview Health Check: Basic platform metadata and uptime
   */
  async getOverview(_req: Request, res: Response): Promise<void> {
    const memory = process.memoryUsage();
    res.status(200).json({
      success: true,
      data: {
        status: 'ONLINE',
        platform: 'TALENTO',
        version: '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        database: 'PostgreSQL 16 via Prisma',
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        memory: {
          rssMb: Math.round(memory.rss / (1024 * 1024)),
          heapUsedMb: Math.round(memory.heapUsed / (1024 * 1024)),
          heapTotalMb: Math.round(memory.heapTotal / (1024 * 1024)),
        },
      },
    });
  }

  /**
   * 2. Liveness Probe: Fast process responsiveness check
   * Returns 200 if the Node.js event loop is operational.
   */
  async getLiveness(_req: Request, res: Response): Promise<void> {
    res.status(200).json({
      status: 'UP',
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * 3. Readiness Probe: Deep dependency & database connectivity check
   * Returns 200 when ready to receive traffic, or 503 if dependencies fail.
   */
  async getReadiness(_req: Request, res: Response): Promise<void> {
    const checks: Record<string, any> = {
      database: 'PENDING',
      storage: 'PENDING',
    };

    let isReady = true;

    // Check PostgreSQL connection via Prisma
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = 'HEALTHY';
    } catch (dbErr: any) {
      checks.database = 'UNHEALTHY';
      checks.databaseError = dbErr.message;
      isReady = false;
    }

    // Check Local Storage directory writeability
    try {
      const storageDir = path.resolve(process.cwd(), process.env.STORAGE_LOCAL_DIR || './uploads');
      if (!fs.existsSync(storageDir)) {
        fs.mkdirSync(storageDir, { recursive: true });
      }
      fs.accessSync(storageDir, fs.constants.W_OK | fs.constants.R_OK);
      checks.storage = 'WRITABLE';
    } catch (storageErr: any) {
      checks.storage = 'UNWRITABLE';
      checks.storageError = storageErr.message;
      isReady = false;
    }

    const memory = process.memoryUsage();
    const payload = {
      status: isReady ? 'READY' : 'NOT_READY',
      checks,
      memory: {
        rssMb: Math.round(memory.rss / (1024 * 1024)),
        heapUsedMb: Math.round(memory.heapUsed / (1024 * 1024)),
      },
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };

    if (isReady) {
      res.status(200).json(payload);
    } else {
      res.status(503).json(payload);
    }
  }
}

export const healthController = new HealthController();
