import { Result, ok } from 'neverthrow';
import { NormalizedIntent, Context, EngineResponse, EngineError } from './types';

export function execute(
  intent: NormalizedIntent,
  _context: Context
): Result<EngineResponse, EngineError> {
  return ok({
    ...intent,
    timestamp: Date.now(),
  });
}
