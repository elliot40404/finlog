import { eq, and, gte, lte, sql, inArray, arrayOverlaps, asc, desc } from 'drizzle-orm';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { v7 as uuidv7 } from 'uuid';

export class UserRepository {
  constructor(private db: PostgresJsDatabase<typeof schema>) {}

  async findByClerkId(clerkUserId: string) {
    return this.db.query.users.findFirst({
      where: eq(schema.users.clerkUserId, clerkUserId),
    });
  }

  async create(clerkUserId: string, email: string, name?: string) {
    const [user] = await this.db
      .insert(schema.users)
      .values({
        id: uuidv7(),
        clerkUserId,
        email,
        name,
      })
      .returning();
    return user;
  }
}

export class TagRepository {
  constructor(private db: PostgresJsDatabase<typeof schema>) {}

  async findByNames(userId: string, names: string[]) {
    return this.db.query.tags.findMany({
      where: and(eq(schema.tags.userId, userId), inArray(schema.tags.name, names)),
    });
  }

  async findFuzzy(userId: string, name: string) {
    return this.db.query.tags.findMany({
      where: and(eq(schema.tags.userId, userId), sql`${schema.tags.name} % ${name}`),
      orderBy: [sql`similarity(${schema.tags.name}, ${name}) desc`],
      limit: 3,
    });
  }

  async create(userId: string, name: string) {
    const [tag] = await this.db
      .insert(schema.tags)
      .values({
        id: uuidv7(),
        userId,
        name,
      })
      .returning();
    return tag;
  }

  async list(userId: string) {
    return this.db.query.tags.findMany({
      where: eq(schema.tags.userId, userId),
      orderBy: [asc(schema.tags.name)],
    });
  }
}

export class CategoryRepository {
  constructor(private db: PostgresJsDatabase<typeof schema>) {}

  async findByName(userId: string, name: string) {
    return this.db.query.categories.findFirst({
      where: and(eq(schema.categories.userId, userId), eq(schema.categories.name, name)),
    });
  }

  async findFuzzy(userId: string, name: string) {
    return this.db.query.categories.findMany({
      where: and(eq(schema.categories.userId, userId), sql`${schema.categories.name} % ${name}`),
      orderBy: [sql`similarity(${schema.categories.name}, ${name}) desc`],
      limit: 3,
    });
  }

  async create(userId: string, name: string) {
    const [cat] = await this.db
      .insert(schema.categories)
      .values({
        id: uuidv7(),
        userId,
        name,
      })
      .returning();
    return cat;
  }

  async list(userId: string) {
    return this.db.query.categories.findMany({
      where: eq(schema.categories.userId, userId),
      orderBy: [asc(schema.categories.name)],
    });
  }
}

export class TransactionRepository {
  constructor(private db: PostgresJsDatabase<typeof schema>) {}

  async findByIdempotency(userId: string, commandId: string) {
    return this.db.query.transactions.findFirst({
      where: and(
        eq(schema.transactions.userId, userId),
        eq(schema.transactions.commandId, commandId)
      ),
    });
  }

  async create(data: typeof schema.transactions.$inferInsert) {
    const [tx] = await this.db.insert(schema.transactions).values(data).returning();
    return tx;
  }

  async update(id: string, data: Partial<typeof schema.transactions.$inferInsert>) {
    const [tx] = await this.db
      .update(schema.transactions)
      .set(data)
      .where(eq(schema.transactions.id, id))
      .returning();
    return tx;
  }

  async findLatest(userId: string) {
    return this.db.query.transactions.findFirst({
      where: eq(schema.transactions.userId, userId),
      orderBy: [desc(schema.transactions.createdAt)],
    });
  }

  async findByShortId(userId: string, shortId: string) {
    return this.db.query.transactions.findFirst({
      where: and(
        eq(schema.transactions.userId, userId),
        sql`right(${schema.transactions.id}::text, 8) = ${shortId}`
      ),
    });
  }

  async getSummary(userId: string, startDate: Date, endDate: Date) {
    const totals = await this.db
      .select({
        action: schema.transactions.action,
        total: sql<number>`sum(${schema.transactions.amount})`.mapWith(Number),
        count: sql<number>`count(*)`.mapWith(Number),
      })
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.userId, userId),
          gte(schema.transactions.occurredAt, startDate),
          lte(schema.transactions.occurredAt, endDate)
        )
      )
      .groupBy(schema.transactions.action);

    const biggestExpense = await this.db.query.transactions.findFirst({
      where: and(
        eq(schema.transactions.userId, userId),
        eq(schema.transactions.action, 'expense'),
        gte(schema.transactions.occurredAt, startDate),
        lte(schema.transactions.occurredAt, endDate)
      ),
      orderBy: [desc(schema.transactions.amount)],
    });

    const smallestExpense = await this.db.query.transactions.findFirst({
      where: and(
        eq(schema.transactions.userId, userId),
        eq(schema.transactions.action, 'expense'),
        gte(schema.transactions.occurredAt, startDate),
        lte(schema.transactions.occurredAt, endDate)
      ),
      orderBy: [asc(schema.transactions.amount)],
    });

    const amountSum = sql<number>`sum(${schema.transactions.amount})`.mapWith(Number);
    const topCategories = await this.db
      .select({
        category: schema.transactions.category,
        total: amountSum,
      })
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.userId, userId),
          eq(schema.transactions.action, 'expense'),
          gte(schema.transactions.occurredAt, startDate),
          lte(schema.transactions.occurredAt, endDate)
        )
      )
      .groupBy(schema.transactions.category)
      .orderBy(desc(amountSum))
      .limit(3);

    return {
      totals,
      biggestExpense,
      smallestExpense,
      topCategories,
    };
  }

  async list(
    userId: string,
    options: {
      action?: string;
      search?: string;
      category?: string;
      tags?: string[];
      minAmount?: number;
      maxAmount?: number;
      startDate?: Date;
      endDate?: Date;
      sortBy?: 'occurredAt' | 'amount' | 'createdAt';
      sortOrder?: 'asc' | 'desc';
      limit?: number;
      offset?: number;
    }
  ) {
    const {
      action,
      search,
      category,
      tags,
      minAmount,
      maxAmount,
      startDate,
      endDate,
      sortBy = 'occurredAt',
      sortOrder = 'desc',
      limit = 5,
      offset = 0,
    } = options;

    const filters = [eq(schema.transactions.userId, userId)];
    if (action) filters.push(eq(schema.transactions.action, action));
    if (category) filters.push(eq(schema.transactions.category, category));
    if (tags && tags.length > 0) filters.push(arrayOverlaps(schema.transactions.tags, tags));
    if (minAmount !== undefined) filters.push(gte(schema.transactions.amount, minAmount));
    if (maxAmount !== undefined) filters.push(lte(schema.transactions.amount, maxAmount));
    if (startDate) filters.push(gte(schema.transactions.occurredAt, startDate));
    if (endDate) filters.push(lte(schema.transactions.occurredAt, endDate));
    if (search) filters.push(sql`${schema.transactions.description} % ${search}`);

    return this.db.query.transactions.findMany({
      where: and(...filters),
      orderBy: [
        sortOrder === 'asc'
          ? asc(schema.transactions[sortBy as keyof typeof schema.transactions.$inferSelect])
          : desc(schema.transactions[sortBy as keyof typeof schema.transactions.$inferSelect]),
      ],
      limit,
      offset,
    });
  }
}
