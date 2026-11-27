/**
 * TALENTO - Multi-Tier Enterprise Rate Limiter
 * Protects against credential stuffing, DoS attacks, code enumeration, and LLM budget exhaustion.
 */

import { Request, Response, NextFunction } from 'express';
import { sendError } from '../utils/response';

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

export class MemoryRateLimiter {
  private store = new Map<string, RateLimitRecord>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly tierName: string;
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(tierName: string, windowMs: number, maxRequests: number) {
    this.tierName = tierName;
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;

    // Periodic sweep every 5 minutes to prevent unbounded memory growth
    this.cleanupTimer = setInterval(() => this.cleanup(), 5 * 60 * 1000);
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, record] of this.store.entries()) {
      if (now > record.resetAt) {
        this.store.delete(key);
      }
    }
  }

  public reset(): void {
    this.store.clear();
  }

  public destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.store.clear();
  }

  public middleware() {
    return (req: Request, res: Response, next: NextFunction): void => {
      // In test mode, allow header bypass if explicitly requested
      if (process.env.NODE_ENV === 'test' && req.headers['x-bypass-ratelimit'] === 'true') {
        return next();
      }

      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.ip ||
        req.socket.remoteAddress ||
        'unknown-ip';
      const key = `${this.tierName}:${clientIp}`;
      const now = Date.now();

      let record = this.store.get(key);
      if (!record || now > record.resetAt) {
        record = { count: 1, resetAt: now + this.windowMs };
        this.store.set(key, record);
      } else {
        record.count += 1;
      }

      const remaining = Math.max(0, this.maxRequests - record.count);
      const resetSeconds = Math.ceil((record.resetAt - now) / 1000);

      res.setHeader('RateLimit-Limit', this.maxRequests);
      res.setHeader('RateLimit-Remaining', remaining);
      res.setHeader('RateLimit-Reset', resetSeconds);

      if (record.count > this.maxRequests) {
        res.setHeader('Retry-After', resetSeconds);
        sendError(
          res,
          `Too many requests on ${this.tierName}. Rate limit exceeded. Try again in ${resetSeconds} seconds.`,
          429
        );
        return;
      }

      next();
    };
  }
}

// 1. Global API Limiter: 120 req / 1 min
export const globalLimiterInstance = new MemoryRateLimiter('global', 60 * 1000, 120);
export const rateLimiter = globalLimiterInstance.middleware();

// 2. Strict Authentication Limiter: 15 attempts / 15 mins (anti-brute force / credential stuffing)
export const authLimiterInstance = new MemoryRateLimiter('auth', 15 * 60 * 1000, 15);
export const authRateLimiter = authLimiterInstance.middleware();

// 3. Assessment Gate Invitation Limiter: 30 attempts / 5 mins (anti-enumeration of access codes)
export const gateLimiterInstance = new MemoryRateLimiter('gate', 5 * 60 * 1000, 30);
export const assessmentGateRateLimiter = gateLimiterInstance.middleware();

// 4. AI Provider & Evaluation Limiter: 30 requests / 1 min (anti-exhaustion of LLM budgets)
export const aiLimiterInstance = new MemoryRateLimiter('ai', 60 * 1000, 30);
export const aiRateLimiter = aiLimiterInstance.middleware();

export function resetAllRateLimiters(): void {
  globalLimiterInstance.reset();
  authLimiterInstance.reset();
  gateLimiterInstance.reset();
  aiLimiterInstance.reset();
}
