import { request } from './network.js';
import { v7 as uuidv7 } from 'uuid';
import logSymbols from 'log-symbols';
import chalk from 'chalk';
import ora from 'ora';
import { CommandResponse, SystemResponse, Transaction } from './types.js';

export async function executeSingleCommand(input: string) {
  const spinner = ora('Executing command...').start();

  try {
    const result = (await request('/command', {
      method: 'POST',
      body: JSON.stringify({
        command_id: uuidv7(),
        input,
        context: {},
      }),
    })) as CommandResponse;

    spinner.stop();
    renderResult(result);
  } catch (err: unknown) {
    spinner.stop();
    renderError(err);
    process.exit(1);
  }
}

export function renderResult(result: CommandResponse) {
  // Handle System Response (Help)
  if ('type' in result && result.type === 'system_response') {
    renderSystemResponse((result as SystemResponse).data);
    return;
  }

  // Handle Updates
  const tx = result as Transaction & { meta?: { updated?: boolean } };
  const prefix = tx.meta?.updated ? chalk.blue('UPDATED: ') : '';
  const shortId = tx.id ? `[${chalk.gray(tx.id.slice(-8))}] ` : '';

  console.log(
    `${logSymbols.success} ${shortId}${prefix}${chalk.bold.green(tx.action.toUpperCase())}: ${chalk.white(tx.description)}`
  );
  console.log(`   ${chalk.gray('Amount:')}   ${chalk.yellow((tx.amount / 100).toFixed(2))}`);
  if (tx.category) {
    console.log(`   ${chalk.gray('Category:')} ${chalk.magenta(tx.category)}`);
  }
  if (tx.tags && tx.tags.length > 0) {
    console.log(`   ${chalk.gray('Tags:')}     ${chalk.cyan(tx.tags.join(', '))}`);
  }
  console.log(`   ${chalk.gray('Date:')}     ${new Date(tx.occurredAt).toLocaleString()}`);
}

function renderSystemResponse(data: SystemResponse['data']) {
  console.log(chalk.bold.blue(`\n── ${data.title} ──`));
  if (data.description) console.log(`  ${data.description}`);
  if (data.usage) console.log(`\n  ${chalk.gray('Usage:')} ${chalk.cyan(data.usage)}`);

  if (data.examples) {
    console.log(`\n  ${chalk.gray('Examples:')}`);
    data.examples.forEach((ex: string) => console.log(`    ${ex}`));
  }

  if (data.commands) {
    console.log(`\n  ${chalk.gray('Available Topics:')}`);
    console.log(`    ${data.commands.join(', ')}`);
  }
  console.log();
}

export function renderError(err: unknown) {
  const error = err as {
    body?: { error?: { code: string; message: string }; code?: string; message?: string };
  };

  const code = error.body?.error?.code || error.body?.code || 'UNKNOWN_ERROR';

  const message =
    error.body?.error?.message || error.body?.message || 'An unexpected error occurred';

  console.error(`${logSymbols.error} ${chalk.bold.red(code)}`);

  console.error(`   ${chalk.red(message)}`);
}
