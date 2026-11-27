import type { Request, Response, NextFunction } from 'express';

interface WindowCounter {
  count: number;
  resetAt: number;
}

/**
 * Lightweight fixed-window rate limiter middleware to protect upstream APIs and Gemini quota.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}) {
  const buckets = new Map<string, WindowCounter>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const rawForwarded = req.headers['x-forwarded-for'];
    const forwardedHeader = Array.isArray(rawForwarded) ? rawForwarded[0] : rawForwarded;
    const clientIp =
      forwardedHeader?.split(',')[0]?.trim() ||
      req.ip ||
      'unknown';
    const key = `${options.keyPrefix ?? 'api'}:${clientIp}`;
    const now = Date.now();

    // Opportunistic sweep when map grows large
    if (buckets.size > 2000) {
      for (const [bucketKey, counter] of buckets.entries()) {
        if (now > counter.resetAt) {
          buckets.delete(bucketKey);
        }
      }
    }

    const current = buckets.get(key);
    if (!current || now > current.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait briefly before sending another request.',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    current.count += 1;
    next();
  };
}
