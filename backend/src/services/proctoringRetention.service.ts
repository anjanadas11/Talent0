import fs from 'fs';
import path from 'path';
import { prisma } from '../database/prisma';

export interface RetentionCleanupResult {
  processed: number;
  purged: number;
  errors: number;
  cutoffDate: Date;
  retentionDays: number;
  details: Array<{
    incidentId: string;
    filePath: string | null;
    status: 'PURGED' | 'ALREADY_PURGED' | 'FILE_NOT_FOUND' | 'ERROR';
    error?: string;
  }>;
}

export class ProctoringRetentionService {
  private defaultRetentionDays: number;

  constructor() {
    this.defaultRetentionDays = parseInt(process.env.PROCTORING_RETENTION_DAYS || '30', 10);
  }

  /**
   * Get retention threshold days
   */
  getRetentionDays(overrideDays?: number): number {
    return overrideDays ?? this.defaultRetentionDays;
  }

  /**
   * Calculate cutoff timestamp for retention policy
   */
  getCutoffDate(retentionDays?: number): Date {
    const days = this.getRetentionDays(retentionDays);
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  }

  /**
   * Check whether an evidence frame is expired according to policy
   */
  isEvidenceExpired(timestamp: Date, retentionDays?: number): boolean {
    const cutoff = this.getCutoffDate(retentionDays);
    return timestamp.getTime() < cutoff.getTime();
  }

  /**
   * Idempotent cleanup job that purges evidence older than retentionDays (default 30 days)
   */
  async cleanupExpiredEvidence(retentionDays?: number): Promise<RetentionCleanupResult> {
    const days = this.getRetentionDays(retentionDays);
    const cutoff = this.getCutoffDate(days);

    console.log(`[ProctoringRetentionService] Running retention purge for evidence older than ${days} days (Cutoff: ${cutoff.toISOString()})`);

    // Find all proctoring events older than cutoff with non-purged evidence snapshots
    const expiredEvents = await prisma.proctoringEvent.findMany({
      where: {
        timestamp: { lt: cutoff },
        evidenceSnapshotUrl: {
          not: null,
          notIn: ['[PURGED_RETENTION_POLICY]', ''],
        },
      },
      select: {
        id: true,
        evidenceSnapshotUrl: true,
        timestamp: true,
        metadata: true,
      },
    });

    const result: RetentionCleanupResult = {
      processed: expiredEvents.length,
      purged: 0,
      errors: 0,
      cutoffDate: cutoff,
      retentionDays: days,
      details: [],
    };

    const uploadsBase = path.resolve(process.cwd(), 'uploads', 'proctoring');

    for (const event of expiredEvents) {
      const snapUrl = event.evidenceSnapshotUrl;
      if (!snapUrl || snapUrl === '[PURGED_RETENTION_POLICY]') {
        result.details.push({
          incidentId: event.id,
          filePath: null,
          status: 'ALREADY_PURGED',
        });
        continue;
      }

      const filename = path.basename(snapUrl);
      const diskPath = path.join(uploadsBase, filename);

      // Security check: ensure target is strictly inside uploads/proctoring and matches snap-*
      const isSafePath = diskPath.startsWith(uploadsBase) && filename.startsWith('snap-');
      if (!isSafePath) {
        console.error(`[ProctoringRetentionService] Security Warning: Refusing to delete non-snapshot path: ${diskPath}`);
        result.errors++;
        result.details.push({
          incidentId: event.id,
          filePath: diskPath,
          status: 'ERROR',
          error: 'Unsafe path: target outside proctoring uploads directory',
        });
        continue;
      }

      try {
        let fileStatus: 'PURGED' | 'FILE_NOT_FOUND' = 'PURGED';
        if (fs.existsSync(diskPath)) {
          fs.unlinkSync(diskPath);
          console.log(`[ProctoringRetentionService] Purged evidence file: ${filename}`);
        } else {
          fileStatus = 'FILE_NOT_FOUND';
          console.warn(`[ProctoringRetentionService] File already missing from disk: ${filename}`);
        }

        // Update database reference consistently
        const existingMeta = (event.metadata as any) || {};
        await prisma.proctoringEvent.update({
          where: { id: event.id },
          data: {
            evidenceSnapshotUrl: '[PURGED_RETENTION_POLICY]',
            purgedAt: new Date(),
            metadata: {
              ...existingMeta,
              purgedAt: new Date().toISOString(),
              retentionPolicyDays: days,
              originalSnapshotUrl: snapUrl,
              purgeStatus: 'PURGED_SUCCESS',
            },
          },
        });

        result.purged++;
        result.details.push({
          incidentId: event.id,
          filePath: diskPath,
          status: fileStatus,
        });
      } catch (err: any) {
        console.error(`[ProctoringRetentionService] Failed to purge incident ${event.id}:`, err);
        result.errors++;

        // Track retry attempt in database
        try {
          const existingMeta = (event.metadata as any) || {};
          await prisma.proctoringEvent.update({
            where: { id: event.id },
            data: {
              metadata: {
                ...existingMeta,
                purgeFailedAt: new Date().toISOString(),
                purgeRetryCount: ((existingMeta.purgeRetryCount || 0) as number) + 1,
                lastPurgeError: err?.message || 'File unlink failed',
              },
            },
          });
        } catch {
          // Non-critical
        }

        result.details.push({
          incidentId: event.id,
          filePath: diskPath,
          status: 'ERROR',
          error: err?.message,
        });
      }
    }

    console.log(`[ProctoringRetentionService] Completed retention purge: ${result.purged} purged, ${result.errors} errors, ${result.processed} processed.`);
    return result;
  }
}

export const proctoringRetentionService = new ProctoringRetentionService();
