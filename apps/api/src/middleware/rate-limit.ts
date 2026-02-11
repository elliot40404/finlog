import { Context, Next } from 'hono';
import { logger } from '../logger';

interface RateLimitConfig {
  windowMs: number;
  limit: number;
}

const store = new Map<string, { count: number; resetTime: number }>();

export const rateLimit = (config: RateLimitConfig) => {
  return async (c: Context, next: Next) => {
    // For Cloudflare Workers, we get the IP from the header
    const ip = c.req.header('cf-connecting-ip') || 'anonymous';
    const now = Date.now();

    let record = store.get(ip);

    if (!record || now > record.resetTime) {
      record = {
        count: 0,
        resetTime: now + config.windowMs,
      };
    }

    record.count++;
    store.set(ip, record);

    // Cleanup store occasionally (primitive)
    if (store.size > 1000) {
      const pruneNow = Date.now();
      for (const [key, val] of store.entries()) {
        if (pruneNow > val.resetTime) store.delete(key);
      }
    }

    if (record.count > config.limit) {
      logger.warn({ ip, count: record.count }, 'Rate limit exceeded');
      return c.json(
        {
          type: 'executor_error',
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please try again later.',
        },
        429
      );
    }

    await next();
  };
};
