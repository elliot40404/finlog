import { Result, ok } from 'neverthrow';
import { ParsedCommand, NormalizedIntent, EngineError } from './types';

export function normalize(command: ParsedCommand): Result<NormalizedIntent, EngineError> {
  if (command.verb === 'system') {
    return ok({
      intent: 'system',
      amount: 0,
      description: '',
      systemAction: command.description,
      systemArgs: command.tags,
      tags: [],
    });
  }

  const intent = command.verb === 'add' ? 'income' : 'expense';

  return ok({
    intent,
    amount: command.amount!,
    description: command.description!,
    category: command.category,
    tags: command.tags,
  });
}
