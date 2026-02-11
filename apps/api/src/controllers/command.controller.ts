import { Context } from 'hono';
import { z } from 'zod';
import { CommandService } from '../services/command.service';
import {
  UserRepository,
  TransactionRepository,
  TagRepository,
  CategoryRepository,
} from '../repositories';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { getAuth } from '@hono/clerk-auth';
import { ClerkAuth } from '../types';

export const commandSchema = z.object({
  command_id: z.string().uuid(),
  input: z.string().min(1),
  context: z.record(z.string(), z.any()).optional(),
  confirmedTags: z.array(z.string()).optional(),
  confirmedCategory: z.string().optional(),
});

export class CommandController {
  static async handle(c: Context) {
    const auth = (c.get('clerkAuth') || getAuth(c)) as ClerkAuth;

    if (!auth?.userId) {
      return c.json({ type: 'executor_error', code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const validated = commandSchema.safeParse(body);

    if (!validated.success) {
      return c.json(
        {
          type: 'executor_error',
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          errors: validated.error.flatten(),
        },
        400
      );
    }

    const { command_id, input, context, confirmedTags, confirmedCategory } = validated.data;
    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });

    try {
      const userRepo = new UserRepository(db);
      const transactionRepo = new TransactionRepository(db);
      const tagRepo = new TagRepository(db);
      const categoryRepo = new CategoryRepository(db);
      const service = new CommandService(userRepo, transactionRepo, tagRepo, categoryRepo);

      const result = await service.executeCommand({
        clerkUserId: auth.userId,
        commandId: command_id,
        input,
        context,
        confirmedTags,
        confirmedCategory,
      });

      if (result.type === 'engine_error') {
        return c.json({ type: 'error', error: result.error }, 400);
      }

      if (result.type === 'awaiting_confirmation') {
        return c.json(result, 200);
      }

      if (result.type === 'executor_error') {
        return c.json(result, 400);
      }

      return c.json(result.type === 'success' ? result.data : result);
    } finally {
      await queryClient.end();
    }
  }

  static async help(c: Context) {
    const topic = c.req.query('topic');
    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });

    try {
      const userRepo = new UserRepository(db);
      const transactionRepo = new TransactionRepository(db);
      const tagRepo = new TagRepository(db);
      const categoryRepo = new CategoryRepository(db);
      const service = new CommandService(userRepo, transactionRepo, tagRepo, categoryRepo);

      // We use a dummy userId since help content is static and doesn't depend on the user
      const result = await service.executeCommand({
        clerkUserId: 'public',
        commandId: '00000000-0000-0000-0000-000000000000',
        input: `help ${topic || ''}`,
      });

      return c.json(result);
    } finally {
      await queryClient.end();
    }
  }
}
