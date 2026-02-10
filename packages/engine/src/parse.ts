import { Result, ok, err } from 'neverthrow';
import { Token, ParsedCommand, EngineError } from './types';

export function parse(tokens: Token[]): Result<ParsedCommand, EngineError> {
  if (tokens.length === 0) {
    return err({
      code: 'EMPTY_INPUT',
      message: 'No tokens found',
      stage: 'parse',
    });
  }

  const systemVerbs = ['category', 'cat', 'tag', 'tags-list', 'help'];

  // 1. Handle System Commands (Verbs like 'category', 'tag', etc.)
  if (tokens[0].type === 'VERB' && systemVerbs.includes(tokens[0].value)) {
    return ok({
      verb: 'system',
      description: tokens[0].value,
      tags: tokens.slice(1).map((t) => t.value),
    });
  }

  const command: ParsedCommand = {
    tags: [],
  };
  let currentTokenIndex = 0;

  // Rule: If the first token is a STRING and not a VERB, it's an UNKNOWN_VERB
  if (tokens[0].type === 'STRING') {
    return err({
      code: 'UNKNOWN_VERB',
      message: `Unknown command: "${tokens[0].value}"`,
      stage: 'parse',
    });
  }

  // Check for verb (finance verbs like 'add', 'rm')
  if (tokens[currentTokenIndex].type === 'VERB') {
    command.verb = tokens[currentTokenIndex].value;
    currentTokenIndex++;
  }

  // Check for amount
  if (currentTokenIndex < tokens.length && tokens[currentTokenIndex].type === 'NUMBER') {
    command.amount = parseFloat(tokens[currentTokenIndex].value);
    currentTokenIndex++;
  } else if (
    currentTokenIndex < tokens.length &&
    tokens[currentTokenIndex].type !== 'CATEGORY' &&
    tokens[currentTokenIndex].type !== 'TAG'
  ) {
    return err({
      code: 'INVALID_AMOUNT',
      message: `Expected number, found "${tokens[currentTokenIndex].value}"`,
      stage: 'parse',
    });
  }

  // 2. Separate Segments by Dots
  const remainingTokens = tokens.slice(currentTokenIndex);
  const fullLine = remainingTokens.map((t) => t.value).join(' ');
  const segments = fullLine.split('.').map((s) => s.trim());

  const clean = (s: string) => s.replace(/^[!#]/, '');

  if (segments.length > 1) {
    // Dot Syntax path
    command.description = segments[0];
    if (segments[1]) command.category = clean(segments[1]);
    if (segments[2]) {
      command.tags.push(...segments[2].split(/\s+/).filter(Boolean).map(clean));
    }
  }

  // 3. Always check for Explicit Symbols (! and #)
  for (const token of remainingTokens) {
    if (token.type === 'CATEGORY') {
      command.category = token.value;
    } else if (token.type === 'TAG') {
      if (!command.tags.includes(token.value)) {
        command.tags.push(token.value);
      }
    }
  }

  // 4. Final Description cleanup
  if (segments.length <= 1) {
    const descParts = [];
    for (const token of remainingTokens) {
      if (token.type !== 'CATEGORY' && token.type !== 'TAG') {
        descParts.push(token.value);
      }
    }
    command.description = descParts.join(' ');
  } else {
    const descTokens = segments[0].split(/\s+/);
    command.description = descTokens
      .filter((t) => !t.startsWith('!') && !t.startsWith('#'))
      .join(' ');
  }

  return ok(command);
}