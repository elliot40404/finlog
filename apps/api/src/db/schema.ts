import { pgTable, text, uuid, timestamp, integer, index } from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  clerkUserId: text('clerk_user_id').unique().notNull(),
  email: text('email').unique().notNull(),
  name: text('name'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  cliSessions: many(cliSessions),
  tags: many(tags),
  categories: many(categories),
}));

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id)
      .notNull(),
    commandId: uuid('command_id').unique().notNull(),
    action: text('action').notNull(),
    amount: integer('amount').notNull(),
    description: text('description').notNull(),
    category: text('category'),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => {
    return [
      index('idx_user_occurred_at').on(table.userId, table.occurredAt),
      index('idx_description_fuzzy').using('gin', sql`${table.description} gin_trgm_ops`),
    ];
  }
);

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id)
      .notNull(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => {
    return [
      index('idx_tag_user_name').on(table.userId, table.name),
      index('idx_tag_name_fuzzy').using('gin', sql`${table.name} gin_trgm_ops`),
    ];
  }
);

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id)
      .notNull(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => {
    return [
      index('idx_category_user_name').on(table.userId, table.name),
      index('idx_category_name_fuzzy').using('gin', sql`${table.name} gin_trgm_ops`),
    ];
  }
);

export const tagsRelations = relations(tags, ({ one }) => ({
  user: one(users, {
    fields: [tags.userId],
    references: [users.id],
  }),
}));

export const categoriesRelations = relations(categories, ({ one }) => ({
  user: one(users, {
    fields: [categories.userId],
    references: [users.id],
  }),
}));

export const cliSessions = pgTable('cli_sessions', {
  id: uuid('id').primaryKey(), // login_request_id
  userCode: text('user_code').unique().notNull(),
  userId: uuid('user_id').references(() => users.id), // Nullable until verified
  deviceTokenHash: text('device_token_hash').unique(), // Nullable until verified
  status: text('status').notNull().default('pending'), // pending, verified, expired
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const cliSessionsRelations = relations(cliSessions, ({ one }) => ({
  user: one(users, {
    fields: [cliSessions.userId],
    references: [users.id],
  }),
}));
