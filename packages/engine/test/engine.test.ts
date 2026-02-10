import { describe, it, expect } from 'vitest';
import { runCommand } from '../src/engine';

describe('Finlog Engine', () => {
  it('should handle implicit expense', () => {
    const result = runCommand('10 coffee', {});
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.intent).toBe('expense');
      expect(result.value.amount).toBe(10);
      expect(result.value.description).toBe('coffee');
    }
  });

  it('should handle explicit income', () => {
    const result = runCommand('add 1000 salary', {});
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.intent).toBe('income');
      expect(result.value.amount).toBe(1000);
      expect(result.value.description).toBe('salary');
    }
  });

  it('should handle explicit expense', () => {
    const result = runCommand('rm 20 lunch', {});
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.intent).toBe('expense');
      expect(result.value.amount).toBe(20);
      expect(result.value.description).toBe('lunch');
    }
  });

  it('should error on missing description', () => {
    const result = runCommand('10', {});
    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.code).toBe('MISSING_DESCRIPTION');
    }
  });

  it('should error on non-numeric amount after verb', () => {
    const result = runCommand('add abc coffee', {});
    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.code).toBe('INVALID_AMOUNT');
    }
  });

  it('should error on unknown verb', () => {
    const result = runCommand('buy 50 stuff', {});
    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.code).toBe('UNKNOWN_VERB');
    }
  });

  it('should error on negative amount', () => {
    const result = runCommand('rm -20 lunch', {});
    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.code).toBe('NEGATIVE_AMOUNT');
    }
  });

  it('should handle categories and tags (prefix syntax)', () => {
    const result = runCommand('10 coffee !food #daily #work', {});
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.category).toBe('food');
      expect(result.value.tags).toContain('daily');
      expect(result.value.tags).toContain('work');
      expect(result.value.description).toBe('coffee');
    }
  });

  it('should handle categories and tags (dot syntax)', () => {
    const result = runCommand('10 breakfast at cafe. food. morning travel', {});
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.description).toBe('breakfast at cafe');
      expect(result.value.category).toBe('food');
      expect(result.value.tags).toContain('morning');
      expect(result.value.tags).toContain('travel');
    }
  });

  it('should handle system commands (slash commands)', () => {
    const result = runCommand('/help summary', {});
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.intent).toBe('system');
      expect(result.value.systemAction).toBe('help');
      expect(result.value.systemArgs).toContain('summary');
    }
  });

  it('should isolate description in dot syntax even without spaces', () => {
    const result = runCommand('10 coffee.food.daily', {});
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.description).toBe('coffee');
      expect(result.value.category).toBe('food');
      expect(result.value.tags).toContain('daily');
    }
  });
});