import { Context } from 'hono';
import { z } from 'zod';
import { TransactionService } from '../services/transaction.service';
import {
  TransactionRepository,
  UserRepository,
  TagRepository,
  CategoryRepository,
} from '../repositories';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { getAuth } from '@hono/clerk-auth';
import { ClerkAuth } from '../types';

const listQuerySchema = z.object({
  action: z.enum(['income', 'expense']).optional(),
  search: z.string().optional(),
  category: z.string().optional(),
  tags: z.union([z.string(), z.array(z.string())]).optional(),
  minAmount: z.coerce.number().optional(),
  maxAmount: z.coerce.number().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  sortBy: z.enum(['occurredAt', 'amount', 'createdAt']).default('occurredAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  limit: z.coerce.number().int().positive().max(100).default(5),
  offset: z.coerce.number().int().nonnegative().default(0),
});

export class TransactionController {
  static async list(c: Context) {
    const auth = (c.get('clerkAuth') || getAuth(c)) as ClerkAuth;

    if (!auth?.userId) {
      return c.json({ type: 'executor_error', code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
    }

    const query = c.req.query();
    const allQuery = c.req.queries();
    const tags = allQuery['tags'];

    const validated = listQuerySchema.safeParse({ ...query, tags });

    if (!validated.success) {
      return c.json(
        {
          type: 'executor_error',
          code: 'VALIDATION_ERROR',
          message: 'Invalid query parameters',
          errors: validated.error.flatten(),
        },
        400
      );
    }

    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });

    try {
      const userRepo = new UserRepository(db);
      const user = await userRepo.findByClerkId(auth.userId);

      if (!user) {
        return c.json([], 200);
      }

      const transactionRepo = new TransactionRepository(db);
      const service = new TransactionService(transactionRepo);

      const normalizedTags = Array.isArray(validated.data.tags)
        ? validated.data.tags
        : validated.data.tags
          ? [validated.data.tags]
          : undefined;

      const transactions = await service.listTransactions({
        ...validated.data,
        userId: user.id,
        tags: normalizedTags,
        startDate: validated.data.startDate ? new Date(validated.data.startDate) : undefined,
        endDate: validated.data.endDate ? new Date(validated.data.endDate) : undefined,
      });

      return c.json(transactions);
    } finally {
      await queryClient.end();
    }
  }

  static async summary(c: Context) {
    const auth = (c.get('clerkAuth') || getAuth(c)) as ClerkAuth;

    if (!auth?.userId) {
      return c.json({ type: 'executor_error', code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
    }

    const startDateStr = c.req.query('startDate');
    const endDateStr = c.req.query('endDate');

    if (!startDateStr || !endDateStr) {
      return c.json(
        {
          type: 'executor_error',
          code: 'VALIDATION_ERROR',
          message: 'startDate and endDate are required',
        },
        400
      );
    }

    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });

    try {
      const userRepo = new UserRepository(db);
      const user = await userRepo.findByClerkId(auth.userId);

      if (!user) {
        return c.json({ income: 0, expense: 0, net: 0, count: 0 });
      }

      const transactionRepo = new TransactionRepository(db);
      const result = await transactionRepo.getSummary(
        user.id,
        new Date(startDateStr),
        new Date(endDateStr)
      );

      const summary = {
        income: 0,
        expense: 0,
        count: 0,
      };

      for (const row of result.totals) {
        if (row.action === 'income') summary.income = row.total;
        if (row.action === 'expense') summary.expense = row.total;
        summary.count += row.count;
      }

      return c.json({
        ...summary,
        net: summary.income - summary.expense,
        biggestExpense: result.biggestExpense,
        smallestExpense: result.smallestExpense,
        topCategories: result.topCategories,
      });
    } finally {
      await queryClient.end();
    }
  }

  static async getUserMetadata(c: Context) {
    const auth = (c.get('clerkAuth') || getAuth(c)) as ClerkAuth;

    if (!auth?.userId) {
      return c.json({ type: 'executor_error', code: 'UNAUTHORIZED', message: 'Unauthorized' }, 401);
    }

    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });

    try {
      const userRepo = new UserRepository(db);
      const user = await userRepo.findByClerkId(auth.userId);

      if (!user) {
        return c.json({ categories: [], tags: [], recentIds: [] });
      }

      const tagRepo = new TagRepository(db);
      const categoryRepo = new CategoryRepository(db);
      const transactionRepo = new TransactionRepository(db);

      const [tags, categories, transactions] = await Promise.all([
        tagRepo.list(user.id),
        categoryRepo.list(user.id),
        transactionRepo.list(user.id, { limit: 20 }),
      ]);

      return c.json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
        categories: categories.map((cat: { name: string }) => cat.name),
        tags: tags.map((tag: { name: string }) => tag.name),
        recentIds: transactions.map((tx: { id: string }) => tx.id.slice(-8)),
      });
    } finally {
      await queryClient.end();
    }
  }
}
