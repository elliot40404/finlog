import { Hono } from 'hono';
import { logger as honoLogger } from 'hono/logger';
import api from './routes/api';
import { logger } from './logger';

type Bindings = {
  DATABASE_URL: string;
  CLERK_SECRET_KEY: string;
  CLERK_PUBLISHABLE_KEY: string;
  SKIP_AUTH?: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// Structured Logging middleware from Hono
app.use(
  '*',
  honoLogger((str) => {
    logger.info({ msg: str }, 'Request received');
  })
);

// Route everything to api router
app.route('/', api);

// Global Error Handler
app.onError((err, c) => {
  console.error('Unhandled Error:', err); // Force visible in terminal
  logger.error({ err, path: c.req.path }, 'Unhandled error occurred');
  return c.json(
    {
      type: 'executor_error',
      code: 'INTERNAL_SERVER_ERROR',
      message: err.message || 'An unexpected error occurred.',
    },
    500
  );
});

export default app;
