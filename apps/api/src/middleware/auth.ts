import { Context, Next } from 'hono';
import { clerkMiddleware } from '@hono/clerk-auth';
import { logger } from '../logger';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { eq } from 'drizzle-orm';
import { ClerkAuth } from '../types';

export const authMiddleware = async (c: Context, next: Next) => {
  const authHeader = c.req.header('Authorization');

  // 1. Check for Device Token (CLI)
  if (authHeader?.startsWith('Bearer finlog_cli_')) {
    const token = authHeader.replace('Bearer ', '');
    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });

    try {
      const session = await db.query.cliSessions.findFirst({
        where: eq(schema.cliSessions.deviceTokenHash, token),
        with: {
          user: true,
        },
      });

      if (session?.user) {
        logger.info({ userId: session.user.clerkUserId }, 'Authenticated via Device Token');
        (c as Context<{ Variables: { clerkAuth: ClerkAuth } }>).set('clerkAuth', {
          userId: session.user.clerkUserId,
        });
        return next();
      }
    } finally {
      await queryClient.end();
    }
  }

  // 2. Fallback to Clerk or Skip for local dev
  const isPlaceholder = c.env.CLERK_SECRET_KEY === 'sk_test_...';
  const isSkipSet = c.env.SKIP_AUTH === 'true';

  if (isPlaceholder || isSkipSet) {
    logger.info({ userId: 'user_dev_123' }, 'Bypassing auth for local development');
    (c as Context<{ Variables: { clerkAuth: ClerkAuth } }>).set('clerkAuth', {
      userId: 'user_dev_123',
    });
    return next();
  }

  if (!c.env.CLERK_SECRET_KEY || !c.env.CLERK_PUBLISHABLE_KEY) {
    logger.error('Missing Clerk API keys and SKIP_AUTH is not set');
    return c.json(
      {
        type: 'executor_error',
        code: 'AUTH_CONFIGURATION_ERROR',
        message: 'Authentication is not configured.',
      },
      500
    );
  }

  logger.info('Delegating to clerkMiddleware');
  return clerkMiddleware({
    publishableKey: c.env.CLERK_PUBLISHABLE_KEY,
    secretKey: c.env.CLERK_SECRET_KEY,
  })(c, next);
};
