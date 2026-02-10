import { request } from './network.js';
import chalk from 'chalk';
import logSymbols from 'log-symbols';
import Table from 'cli-table3';
import { Transaction } from './types.js';

function formatDate(dateStr: string) {
  const date = new Date(dateStr);
  const day = date.getDate();

  const suffix = (d: number) => {
    if (d > 3 && d < 21) return 'th';
    switch (d % 10) {
      case 1:
        return 'st';
      case 2:
        return 'nd';
      case 3:
        return 'rd';
      default:
        return 'th';
    }
  };

  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(date);
  const month = new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(date);
  const year = date.getFullYear();
  const time = date.toTimeString().split(' ')[0].slice(0, 5);

  return `${weekday} ${day}${suffix(day)} ${month}, ${year} ${time}`;
}

export async function listTransactions(options: {
  action?: string;
  search?: string;
  minAmount?: number;
  maxAmount?: number;
  limit?: number;
  startDate?: Date;
  endDate?: Date;
  sortBy?: string;
  sortOrder?: string;
  category?: string;
  tags?: string[];
}) {
  try {
    const query = new URLSearchParams();
    if (options.action) query.append('action', options.action);
    if (options.search) query.append('search', options.search);
    // Note: minAmount and maxAmount are already in cents if coming from parser,
    // or need conversion if coming from CLI flags.
    // To be safe and consistent, we'll assume the inputs here are absolute values (dollars)
    // and convert them to cents for the API.
    if (options.minAmount !== undefined)
      query.append('minAmount', Math.round(options.minAmount * 100).toString());
    if (options.maxAmount !== undefined)
      query.append('maxAmount', Math.round(options.maxAmount * 100).toString());

    if (options.limit) query.append('limit', options.limit.toString());
    if (options.startDate) query.append('startDate', options.startDate.toISOString());
    if (options.endDate) query.append('endDate', options.endDate.toISOString());
    if (options.sortBy) query.append('sortBy', options.sortBy);
    if (options.sortOrder) query.append('sortOrder', options.sortOrder);
    if (options.category) query.append('category', options.category);
    if (options.tags) options.tags.forEach((t) => query.append('tags', t));

    const transactions = (await request(`/transactions?${query.toString()}`)) as Transaction[];

    if (transactions.length === 0) {
      console.log(chalk.yellow('\nNo transactions found.'));
      return;
    }

    const table = new Table({
      head: [
        chalk.blue('ID'),
        chalk.blue('Date'),
        chalk.blue('Action'),
        chalk.blue('Amount'),
        chalk.blue('Description'),
        chalk.blue('Category'),
        chalk.blue('Tags'),
      ],
      colWidths: [10, 28, 10, 12, 30, 15, 20],
      wordWrap: true,
    });

    for (const tx of transactions) {
      const amountColor = tx.action === 'income' ? chalk.green : chalk.red;
      const amountPrefix = tx.action === 'income' ? '+' : '-';
      const shortId = tx.id.slice(-8);

      const categoryDisplay = tx.category ? chalk.magenta(tx.category) : chalk.gray('-');
      const tagsDisplay =
        tx.tags && tx.tags.length > 0
          ? tx.tags.map((t: string) => chalk.cyan(t)).join('\n')
          : chalk.gray('-');

      table.push([
        chalk.gray(shortId),
        formatDate(tx.occurredAt),
        tx.action.toUpperCase(),
        amountColor(`${amountPrefix}${(tx.amount / 100).toFixed(2)}`),
        tx.description,
        categoryDisplay,
        tagsDisplay,
      ]);
    }

    console.log('\n' + table.toString() + '\n');
  } catch (err: unknown) {
    const error = err as {
      body?: { error?: { code: string; message: string }; code?: string; message?: string };
    };
    const code = error.body?.error?.code || error.body?.code || 'UNKNOWN_ERROR';
    const message =
      error.body?.error?.message || error.body?.message || 'An unexpected error occurred';
    console.error(`${logSymbols.error} ${chalk.bold.red(code)}`);
    console.error(`   ${chalk.red(message)}`);
  }
}
