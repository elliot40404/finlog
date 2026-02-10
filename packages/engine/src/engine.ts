import { Result } from 'neverthrow';
import { Context, EngineResponse, EngineError } from './types';
import { tokenize } from './tokenize';
import { parse } from './parse';
import { validate } from './validate';
import { normalize } from './normalize';
import { execute } from './execute';

export function runCommand(input: string, context: Context): Result<EngineResponse, EngineError> {
  return tokenize(input)
    .andThen(parse)
    .andThen(validate)
    .andThen(normalize)
    .andThen((intent) => execute(intent, context));
}
