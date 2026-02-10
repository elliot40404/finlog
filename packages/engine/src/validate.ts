import { Result, ok, err } from 'neverthrow';
import { ParsedCommand, EngineError } from './types';

export function validate(command: ParsedCommand): Result<ParsedCommand, EngineError> {
  // Skip validation for system commands
  if (command.verb === 'system') {
    return ok(command);
  }

  if (command.amount === undefined || isNaN(command.amount)) {
    return err({
      code: 'INVALID_AMOUNT',
      message: 'A valid numeric amount is required',
      stage: 'validate',
    });
  }

  if (command.amount <= 0) {
    return err({
      code: 'NEGATIVE_AMOUNT',
      message: 'Amount must be greater than zero',
      stage: 'validate',
    });
  }

  if (!command.description || command.description.trim().length === 0) {
    return err({
      code: 'MISSING_DESCRIPTION',
      message: 'A description is required',
      stage: 'validate',
    });
  }

  return ok(command);
}
