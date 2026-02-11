import { runCommand } from '@finlog/engine';
import { v7 as uuidv7 } from 'uuid';
import {
  UserRepository,
  TransactionRepository,
  TagRepository,
  CategoryRepository,
} from '../repositories';
import { ApiResponse, SystemHelpResponse, CommandResult } from '../types';

type ValidationResult =
  | { type: 'validated'; category?: string | null; tags: string[] }
  | {
      type: 'awaiting_confirmation';
      code: 'UNKNOWN_METADATA';
      message: string;
      data: {
        suggestions: { type: 'category' | 'tag'; original: string; matches: string[] }[];
        knownTags: string[];
        knownCategory?: string;
      };
    };

export class CommandService {
  constructor(
    private userRepo: UserRepository,
    private transactionRepo: TransactionRepository,
    private tagRepo: TagRepository,
    private categoryRepo: CategoryRepository
  ) {}

  async executeCommand(params: {
    clerkUserId: string;
    commandId: string;
    input: string;
    context?: Record<string, unknown>;
    confirmedTags?: string[];
    confirmedCategory?: string;
  }): Promise<ApiResponse> {
    const {
      clerkUserId,
      commandId,
      input,
      context = {},
      confirmedTags,
      confirmedCategory,
    } = params;

    // 1. Resolve User
    let user = await this.userRepo.findByClerkId(clerkUserId);
    
    // Allow 'public' user for help/system commands if profile doesn't exist
    if (!user && clerkUserId !== 'public') {
      return {
        type: 'executor_error',
        message: 'User profile not found. Please try logging in again.',
      };
    }

    // 2. Engine execution
    const engineResult = runCommand(input, context);
    if (engineResult.isErr()) {
      return { type: 'engine_error', error: engineResult.error };
    }

    const intent = engineResult.value;

    // 3. Handle System Commands
    if (intent.intent === 'system') {
      return this.handleSystemCommand(
        user?.id || '00000000-0000-0000-0000-000000000000',
        intent.systemAction!,
        intent.systemArgs || [],
        confirmedTags,
        confirmedCategory
      );
    }

    if (!user) {
      return {
        type: 'executor_error',
        message: 'User profile not found. Please try logging in again.',
      };
    }

    // 4. Validation Loop (Categories & Tags)
    const validationResult = await this.validateMetadata(
      user.id,
      intent.category,
      intent.tags || [],
      confirmedCategory,
      confirmedTags
    );

    if (validationResult.type === 'awaiting_confirmation') {
      return validationResult as ApiResponse;
    }

    const finalCategory = validationResult.category;
    const finalTags = validationResult.tags;

    // 5. Ensure metadata is registered
    await this.ensureMetadataRegistered(user.id, finalCategory ?? undefined, finalTags);

    // 6. Idempotency Check
    const existing = await this.transactionRepo.findByIdempotency(user.id, commandId);
    if (existing) {
      return { type: 'success', data: existing };
    }

    // 7. Persistence
    const transaction = await this.transactionRepo.create({
      id: uuidv7(),
      userId: user.id,
      commandId: commandId,
      action: intent.intent,
      amount: Math.round(intent.amount! * 100),
      description: intent.description!,
      category: finalCategory,
      tags: finalTags,
      occurredAt: new Date(intent.timestamp),
      receivedAt: new Date(),
    });

    return { type: 'success', data: transaction };
  }

  private async validateMetadata(
    userId: string,
    category?: string,
    tags: string[] = [],
    confirmedCategory?: string,
    confirmedTags?: string[]
  ): Promise<ValidationResult> {
    const suggestions: { type: 'tag' | 'category'; original: string; matches: string[] }[] = [];

    // Category Validation
    const finalCategory = confirmedCategory || category;
    if (category && !confirmedCategory) {
      const existing = await this.categoryRepo.findByName(userId, category);
      if (!existing) {
        const matches = await this.categoryRepo.findFuzzy(userId, category);
        suggestions.push({
          type: 'category',
          original: category,
          matches: matches.map((m) => m.name),
        });
      }
    }

    // Tag Validation (Dedupe first)
    const uniqueIncomingTags = Array.from(new Set(tags));
    const finalTags = confirmedTags || uniqueIncomingTags;

    if (uniqueIncomingTags.length > 0 && !confirmedTags) {
      const existingTags = await this.tagRepo.findByNames(userId, uniqueIncomingTags);
      const existingNames = new Set(existingTags.map((t) => t.name));
      const missingTags = uniqueIncomingTags.filter((t) => !existingNames.has(t));

      for (const t of missingTags) {
        const matches = await this.tagRepo.findFuzzy(userId, t);
        suggestions.push({ type: 'tag', original: t, matches: matches.map((m) => m.name) });
      }
    }

    if (suggestions.length > 0) {
      return {
        type: 'awaiting_confirmation',
        code: 'UNKNOWN_METADATA',
        message: 'Some metadata is new. Please confirm.',
        data: {
          suggestions,
          knownTags:
            confirmedTags ||
            uniqueIncomingTags.filter((t) => !suggestions.some((s) => s.original === t)),
          knownCategory:
            confirmedCategory ||
            (suggestions.some((s) => s.type === 'category') ? undefined : category),
        },
      };
    }

    return { type: 'validated', category: finalCategory, tags: finalTags };
  }

  private async ensureMetadataRegistered(userId: string, category?: string, tags: string[] = []) {
    if (category) {
      const existing = await this.categoryRepo.findByName(userId, category);
      if (!existing) await this.categoryRepo.create(userId, category);
    }
    for (const tagName of tags) {
      const existing = await this.tagRepo.findByNames(userId, [tagName]);
      if (existing.length === 0) await this.tagRepo.create(userId, tagName);
    }
  }

  private async handleSystemCommand(
    userId: string,
    action: string,
    args: string[],
    confirmedTags?: string[],
    confirmedCategory?: string
  ): Promise<ApiResponse> {
    const actionMap: Record<string, string> = {
      cat: 'category',
      category: 'category',
      tag: 'tag',
      'tags-list': 'tags-list',
      help: 'help',
    };

    const normalizedAction = actionMap[action.toLowerCase()] || action;

    if (normalizedAction === 'category' || normalizedAction === 'tag') {
      if (args.length === 0) {
        return {
          type: 'executor_error',
          message: `Usage: ${normalizedAction} <values> [short_id]`,
        };
      }

      let targetTx;
      const idIndex = args.findIndex((a) => a.length === 8 && /^[0-9a-f]+$/.test(a));
      if (idIndex !== -1) {
        const shortId = args[idIndex];
        targetTx = await this.transactionRepo.findByShortId(userId, shortId);
        if (targetTx) args.splice(idIndex, 1);
      }

      if (!targetTx) {
        targetTx = await this.transactionRepo.findLatest(userId);
      }

      if (!targetTx) return { type: 'executor_error', message: 'No transaction found to update' };

      // Process subtractions (-) and additions
      const toRemove: string[] = [];
      const toAdd: string[] = [];

      for (const arg of args) {
        if (arg.startsWith('-')) toRemove.push(arg.slice(1));
        else toAdd.push(arg);
      }

      if (normalizedAction === 'category') {
        // For category, if there's a removal, clear it. If there's a name, use it.
        let finalCat: string | null = targetTx.category;
        if (toRemove.length > 0 && (!toAdd[0] || toRemove.includes(toAdd[0]))) finalCat = null;
        if (toAdd[0]) finalCat = toAdd[0];

        // Validation
        if (finalCat) {
          const validationResult = await this.validateMetadata(
            userId,
            finalCat,
            [],
            confirmedCategory,
            confirmedTags
          );
          if (validationResult.type === 'awaiting_confirmation')
            return validationResult as ApiResponse;
          finalCat = (validationResult as { category?: string | null }).category ?? null;
          await this.ensureMetadataRegistered(userId, finalCat || undefined);
        }

        const updated = await this.transactionRepo.update(targetTx.id, { category: finalCat });
        return { type: 'success', data: updated, meta: { updated: true } } as CommandResult;
      } else {
        // For tags, append and dedupe
        let currentTags = targetTx.tags || [];
        if (toRemove.length > 0) {
          currentTags = currentTags.filter((t) => !toRemove.includes(t));
        }

        const tagsToValidate = Array.from(new Set([...currentTags, ...toAdd]));

        const validationResult = await this.validateMetadata(
          userId,
          undefined,
          tagsToValidate,
          confirmedCategory,
          confirmedTags
        );

        if (validationResult.type === 'awaiting_confirmation')
          return validationResult as ApiResponse;

        const finalTags = (validationResult as { tags: string[] }).tags ?? [];
        await this.ensureMetadataRegistered(userId, undefined, finalTags);
        const updated = await this.transactionRepo.update(targetTx.id, { tags: finalTags });
        return { type: 'success', data: updated, meta: { updated: true } } as CommandResult;
      }
    }

    if (normalizedAction === 'tags-list') {
      const tags = await this.tagRepo.list(userId);
      return {
        type: 'system_response',
        data: { title: 'User Tags', description: tags.map((t) => t.name).join(', ') },
      };
    }

    if (normalizedAction === 'help') {
      return { type: 'system_response', data: this.getHelpContent(args[0]) };
    }

    return { type: 'executor_error', message: `Unknown system command: ${action}` };
  }

  private getHelpContent(command?: string): SystemHelpResponse {
    const registry: Record<string, SystemHelpResponse> = {
      summary: {
        title: 'Summary Command',
        usage: 'summary [range]',
        examples: [
          'summary today',
          'summary yesterday',
          'summary week',
          'summary last week',
          'summary month',
          'summary last month',
          'summary year',
          'summary last 2 years',
          'summary last 14 days',
        ],
        description: 'Shows totals, savings rate, extremes, and spending breakdown for a period.',
      },
      list: {
        title: 'List Command',
        usage: 'list [filters...]',
        examples: [
          'list (Show last 5 items)',
          'list n:20 (Show last 20 items)',
          'list coffee (Fuzzy search for description)',
          'list cat:food (Filter by category)',
          'list tag:upi tag:swiggy (Filter by multiple tags)',
          'list min:10 max:50 (Amount range filter)',
          'list this week expenses (Mix and match)',
          'list last 3 days sort:amount order:asc (Find cheapest)',
        ],
        description: 'Lists individual transactions with fuzzy search and range filters.',
      },
      add: {
        title: 'Add Income',
        usage: 'add <amount> <description> [ . category ] [ . tags ]',
        examples: [
          'add 5000 salary',
          'add 100 refund . personal',
          'add 2500 gift . friends . party birthday',
          'add 10.50 cash . . savings (skip category)',
        ],
        description: 'Logs a new income entry. Use "." to separate segments.',
      },
      rm: {
        title: 'Remove / Expense',
        usage: 'rm <amount> <description> [ . category ] [ . tags ]',
        examples: [
          'rm 50 dinner',
          '50 lunch (rm is optional if number is first)',
          '15 movie . leisure . weekend friends',
          '10.50 coffee . food . caffeine morning',
        ],
        description: 'Logs a new expense entry. "rm" is optional if amount is first.',
      },
      category: {
        title: 'Manage Categories',
        usage: 'category <name> [short_id] | category -<name>',
        examples: [
          'category groceries (Update last item)',
          'cat food f9ac35cf (Target specific ID)',
          'category -lunch (Clear category from last item)',
        ],
        description:
          'Updates or removes the category of a transaction. Prefix with "-" to remove. Alias: "cat"',
      },
      tag: {
        title: 'Manage Tags',
        usage: 'tag <tag1> [tag2...] [short_id] | tag -<tag1>',
        examples: [
          'tag upi work (Append tags to last item)',
          'tag -work f9ac35cf (Remove specific tag from ID)',
          'tag personal cash shopping (Multi-tag addition)',
        ],
        description: 'Appends or removes tags from a transaction. Prefix with "-" to remove.',
      },
      'tags-list': {
        title: 'List Tags',
        usage: 'tags-list',
        examples: ['tags-list'],
        description: 'Displays all tags you have created so far.',
      },
    };

    if (command && registry[command]) return registry[command];
    return {
      title: 'Finlog Help',
      commands: Object.keys(registry),
      description: 'Type help <command> for details on a specific command.',
    };
  }
}
