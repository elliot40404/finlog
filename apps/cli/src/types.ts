export interface Transaction {
  id: string;
  userId: string;
  commandId: string;
  action: 'income' | 'expense';
  amount: number;
  description: string;
  category?: string;
  tags?: string[];
  occurredAt: string;
  receivedAt: string;
  createdAt: string;
}

export interface SummaryResponse {
  income: number;
  expense: number;
  count: number;
  net: number;
  biggestExpense?: Transaction;
  smallestExpense?: Transaction;
  topCategories: { category: string | null; total: number }[];
}

export interface Suggestion {
  type: 'category' | 'tag';
  original: string;
  matches: string[];
}

export interface AwaitingConfirmationResponse {
  type: 'awaiting_confirmation';
  code: 'UNKNOWN_METADATA';
  message: string;
  data: {
    suggestions: Suggestion[];
    knownTags: string[];
    knownCategory?: string;
  };
}

export interface SystemResponse {
  type: 'system_response';
  data: {
    title: string;
    description?: string;
    usage?: string;
    examples?: string[];
    commands?: string[];
  };
}

export type CommandResponse = Transaction | AwaitingConfirmationResponse | SystemResponse;
