import { EngineError } from '@finlog/engine';

export type CommandResult =
  | { type: 'success'; data: unknown; meta?: { updated?: boolean } }
  | { type: 'engine_error'; error: EngineError }
  | {
      type: 'awaiting_confirmation';
      code: 'UNKNOWN_METADATA';
      message: string;
      data: {
        suggestions: { type: 'category' | 'tag'; original: string; matches: string[] }[];
        knownTags: string[];
        knownCategory?: string;
      };
    }
  | { type: 'executor_error'; message: string; code?: string };

export interface SystemHelpResponse {
  title: string;
  description?: string;
  usage?: string;
  examples?: string[];
  commands?: string[];
}

export interface ClerkAuth {
  userId?: string;
}

export type ApiResponse = CommandResult | { type: 'system_response'; data: SystemHelpResponse };
