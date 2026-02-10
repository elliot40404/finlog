import { Result, ok, err } from 'neverthrow';
import { Token, EngineError } from './types';

export function tokenize(input: string): Result<Token[], EngineError> {
  const trimmed = input.trim();
  if (!trimmed) {
    return err({
      code: 'EMPTY_INPUT',
      message: 'Input cannot be empty',
      stage: 'tokenize',
    });
  }

  const parts = trimmed.split(/\s+/);
  const systemVerbs = ['category', 'cat', 'tag', 'tags-list', 'help'];
  const financeVerbs = ['add', 'rm'];

  const tokens: Token[] = parts.map((part) => {
    const lower = part.toLowerCase();
    if (/^-?\d+(\.\d+)?$/.test(part)) {
      return { type: 'NUMBER', value: part };
    }
    if (financeVerbs.includes(lower) || systemVerbs.includes(lower)) {
      return { type: 'VERB', value: lower };
    }
    // Still support slash for direct bypass if needed, but treat as VERB
    if (part.startsWith('/')) {
      return { type: 'VERB', value: lower.slice(1) };
    }
    if (part.startsWith('!')) {
      return { type: 'CATEGORY', value: part.slice(1) };
    }
    if (part.startsWith('#')) {
      return { type: 'TAG', value: part.slice(1) };
    }
    return { type: 'STRING', value: part };
  });

  return ok(tokens);
}