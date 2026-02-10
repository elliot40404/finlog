import { describe, it, expect } from 'vitest';
import app from '../src/index';
import { v7 as uuidv7 } from 'uuid';
import { Transaction } from '../../cli/src/types';

const mockEnv = {
  CLERK_SECRET_KEY: 'sk_test_...',
  CLERK_PUBLISHABLE_KEY: 'pk_test_...',
  DATABASE_URL: 'postgresql://postgres:password@localhost:5433/finlog',
  SKIP_AUTH: 'true',
};

describe('Finlog API Meta Endpoints', () => {
  it('GET /meta/engine returns version info', async () => {
    const res = await app.request('/meta/engine', {}, mockEnv);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({
      meta_version: 'v1',
      engine_version: 'v1',
      grammar_version: 'v1',
    });
  });

  it('GET /meta/commands returns command list', async () => {
    const res = await app.request('/meta/commands', {}, mockEnv);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { commands: { name: string; syntax: string }[] };
    expect(body.commands).toBeDefined();
    expect(body.commands.length).toBeGreaterThan(0);
  });
});

describe('Finlog API Command Endpoint', () => {
  it('POST /command returns 400 for invalid input (Zod)', async () => {
    const res = await app.request(
      '/command',
      {
        method: 'POST',
        body: JSON.stringify({
          input: '10 coffee',
          // missing command_id
        }),
        headers: { 'Content-Type': 'application/json' },
      },
      mockEnv
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('POST /command successfully creates a transaction', async () => {
    const commandId = uuidv7();
    const res = await app.request(
      '/command',
      {
        method: 'POST',
        body: JSON.stringify({
          command_id: commandId,
          input: '50 dinner. food. night out',
          context: {},
          confirmedTags: ['night', 'out'], // Bypass interactive loop
        }),
        headers: { 'Content-Type': 'application/json' },
      },
      mockEnv
    );

    expect(res.status).toBe(200);
    const tx = (await res.json()) as {
      description: string;
      category: string;
      amount: number;
      commandId: string;
    };

    expect(tx.description).toBe('dinner');
    expect(tx.category).toBe('food');
    expect(tx.amount).toBe(5000); // 50.00 in cents
    expect(tx.commandId).toBe(commandId);
  });

  it('POST /command handles system commands (help)', async () => {
    const res = await app.request(
      '/command',
      {
        method: 'POST',
        body: JSON.stringify({
          command_id: uuidv7(),
          input: '/help list',
          context: {},
        }),
        headers: { 'Content-Type': 'application/json' },
      },
      mockEnv
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { type: string; data: { title: string } };
    expect(body.type).toBe('system_response');
    expect(body.data.title).toContain('List');
  });
});

describe('Finlog API Transaction Endpoints', () => {
  it('GET /transactions returns a list', async () => {
    const res = await app.request('/transactions?limit=1', {}, mockEnv);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Transaction[];
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeLessThanOrEqual(1);
  });

  it('GET /transactions/summary returns aggregates', async () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const end = now.toISOString();

    const res = await app.request(
      `/transactions/summary?startDate=${start}&endDate=${end}`,
      {},
      mockEnv
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toHaveProperty('income');
    expect(body).toHaveProperty('expense');
    expect(body).toHaveProperty('net');
    expect(body).toHaveProperty('topCategories');
  });
});
