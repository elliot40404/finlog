import { TransactionRepository } from '../repositories';
import { logger } from '../logger';

export class TransactionService {
  constructor(private transactionRepo: TransactionRepository) {}

  async listTransactions(params: {
    userId: string;
    action?: string;
    search?: string;
    category?: string;
    tags?: string[];
    minAmount?: number;
    maxAmount?: number;
    startDate?: Date;
    endDate?: Date;
    sortBy?: 'occurredAt' | 'amount' | 'createdAt';
    sortOrder?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  }) {
    logger.info({ userId: params.userId, action: params.action }, 'Listing transactions');
    return this.transactionRepo.list(params.userId, params);
  }
}
