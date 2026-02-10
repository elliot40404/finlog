import { Hono } from 'hono';
import { CommandController } from '../controllers/command.controller';
import { AuthController } from '../controllers/auth.controller';
import { TransactionController } from '../controllers/transaction.controller';
import { authMiddleware } from '../middleware/auth';

type Bindings = {
  DATABASE_URL: string;
  CLERK_SECRET_KEY: string;
  CLERK_PUBLISHABLE_KEY: string;
  SKIP_AUTH?: string;
};

const api = new Hono<{ Bindings: Bindings }>();

// Meta (Public)
api.get('/meta/engine', (c) =>
  c.json({
    meta_version: 'v1',
    engine_version: 'v1',
    grammar_version: 'v1',
  })
);

api.get('/meta/user', authMiddleware, TransactionController.getUserMetadata);

api.get('/meta/commands', (c) =>
  c.json({
    commands: [
      { name: 'implicit_expense', syntax: '<amount> <desc>' },
      { name: 'add', syntax: 'add <amount> <desc>' },
      { name: 'rm', syntax: 'rm <amount> <desc>' },
      { name: 'list', syntax: 'list [filters...]' },
    ],
  })
);

api.get('/meta/autocomplete', (c) =>
  c.json({
    verbs: ['add', 'rm', 'list'],
    fields: ['--action', '--search', '--sort-by', '--sort-order'],
  })
);

// Auth (CLI flow)
api.get('/auth/cli/verify-page', AuthController.renderVerifyPage);
api.post('/auth/cli/start', AuthController.start);
api.get('/auth/cli/status', AuthController.status);
api.post('/auth/cli/verify', authMiddleware, AuthController.verify);

// Command (Protected)
api.post('/command', authMiddleware, CommandController.handle);

// Transactions (Protected)
api.get('/transactions', authMiddleware, TransactionController.list);
api.get('/transactions/summary', authMiddleware, TransactionController.summary);

export default api;
