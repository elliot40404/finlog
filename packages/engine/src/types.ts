export type Intent = 'income' | 'expense' | 'system';

export type Context = Record<string, unknown>;

export interface EngineResponse {
  intent: Intent;
  amount?: number;
  description?: string;
  category?: string;
  tags?: string[];
  systemAction?: string;
  systemArgs?: string[];
  timestamp: number;
}

export type ErrorCode =
  | 'EMPTY_INPUT'
  | 'INVALID_TOKEN'
  | 'UNEXPECTED_TOKEN'
  | 'MISSING_DESCRIPTION'
  | 'INVALID_AMOUNT'
  | 'UNKNOWN_VERB'
  | 'NEGATIVE_AMOUNT';

export interface EngineError {
  code: ErrorCode;
  message: string;
  stage: 'tokenize' | 'parse' | 'validate' | 'normalize' | 'execute';
}

export interface Token {
  type: 'NUMBER' | 'VERB' | 'STRING' | 'CATEGORY' | 'TAG';
  value: string;
}

export interface ParsedCommand {
  verb?: string;
  amount?: number;
  description?: string;
  category?: string;
  tags: string[];
}

export interface NormalizedIntent {
  intent: Intent;
  amount: number;
  description: string;
  category?: string;
  tags: string[];
}
