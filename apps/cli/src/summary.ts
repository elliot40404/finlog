import { request } from './network.js';
import chalk from 'chalk';
import logSymbols from 'log-symbols';
import { SummaryResponse } from './types.js';

export async function showSummary(options: { startDate?: Date; endDate?: Date; label?: string }) {
  try {
    const query = new URLSearchParams();
    if (options.startDate) query.append('startDate', options.startDate.toISOString());
    if (options.endDate) query.append('endDate', options.endDate.toISOString());

    const result = (await request(`/transactions/summary?${query.toString()}`)) as SummaryResponse;

    const label = options.label || 'Financial Snapshot';
    const netColor = result.net >= 0 ? chalk.green : chalk.red;
    const netPrefix = result.net >= 0 ? '+' : '';

    // Savings Rate Calculation
    let savingsRateDisplay = '';
    if (result.income > 0) {
      const rate = (result.net / result.income) * 100;
      if (rate >= 0) {
        savingsRateDisplay = chalk.gray(` (${rate.toFixed(1)}% Savings Rate)`);
      } else {
        savingsRateDisplay = chalk.red(` (${Math.abs(rate).toFixed(1)}% Deficit)`);
      }
    }

    console.log(chalk.bold(`\n── ${label} ──`));
    console.log(
      `  ${chalk.gray('Income:')}   ${chalk.green(`+${(result.income / 100).toFixed(2)}`)}`
    );
    console.log(
      `  ${chalk.gray('Expenses:')} ${chalk.red(`-${(result.expense / 100).toFixed(2)}`)}`
    );
    console.log(chalk.gray('  ' + '─'.repeat(32)));
    console.log(
      `  ${chalk.gray('Net:')}      ${netColor(`${netPrefix}${(result.net / 100).toFixed(2)}`)}${savingsRateDisplay}`
    );
    console.log(`  ${chalk.gray('Count:')}    ${result.count} transactions`);

    if (result.biggestExpense || result.topCategories.length > 0) {
      console.log(chalk.bold('\n── Insights ──'));

      if (result.biggestExpense) {
        const id = chalk.gray(` [${result.biggestExpense.id.slice(-8)}]`);
        console.log(
          `  ${chalk.yellow('Biggest Hit:')}  $${(result.biggestExpense.amount / 100).toFixed(2)} (${result.biggestExpense.description})${id}`
        );
      }

      if (result.smallestExpense && result.smallestExpense.id !== result.biggestExpense?.id) {
        const id = chalk.gray(` [${result.smallestExpense.id.slice(-8)}]`);
        console.log(
          `  ${chalk.cyan('Smallest:')}     $${(result.smallestExpense.amount / 100).toFixed(2)} (${result.smallestExpense.description})${id}`
        );
      }

      if (result.topCategories.length > 0) {
        console.log(`  ${chalk.gray('Top Categories:')}`);
        for (const cat of result.topCategories) {
          const name = cat.category || 'un-categorized';
          console.log(`    ${chalk.white(name.padEnd(15))} $${(cat.total / 100).toFixed(2)}`);
        }
      }
    }

    console.log(chalk.gray('\n' + '─'.repeat(40)) + '\n');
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
