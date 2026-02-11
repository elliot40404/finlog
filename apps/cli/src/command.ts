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
    const error = err as { status?: number };
    
    // If help fails due to auth, try public help endpoint
    if (error.status === 401 && input.startsWith('help')) {
      try {
        const topic = input.split(' ')[1] || '';
        const publicResult = (await request(`/help?topic=${topic}`)) as CommandResponse;
        renderResult(publicResult);
        return;
      } catch {
        // Fall through to original error if public help also fails
      }
    }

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
    status?: number;
    body?: { error?: { code: string; message: string }; code?: string; message?: string };
  };

  if (error.status === 429) {
    console.error(`${logSymbols.error} ${chalk.bold.red('RATE_LIMIT_EXCEEDED')}`);
    console.error(`   ${chalk.red('Too many requests. Please wait a few minutes before trying again.')}`);
    return;
  }

  const code = error.body?.error?.code || error.body?.code || 'UNKNOWN_ERROR';
  const message = error.body?.error?.message || error.body?.message || 'An unexpected error occurred';

  // Actionable Friendly Errors
  if (code === 'UNAUTHORIZED') {
    console.error(`${logSymbols.error} ${chalk.bold.red('AUTHENTICATION REQUIRED')}`);
    console.error(`   ${chalk.red('You need to be logged in to do that.')}`);
    console.log(`   ${chalk.gray('Action:')} Run ${chalk.cyan('finlog login')} to authenticate.\n`);
    return;
  }

  if (code === 'SERVER_UNAVAILABLE') {
    console.error(`${logSymbols.error} ${chalk.bold.red('CANNOT CONNECT TO SERVER')}`);
    console.error(`   ${chalk.red(message)}`);
    console.log(`   ${chalk.gray('Action:')} Check your internet or update the API URL with ${chalk.cyan('finlog config set-url <url>')}.\n`);
    return;
  }

  if (code === 'VALIDATION_ERROR') {
    console.error(`${logSymbols.error} ${chalk.bold.red('INVALID INPUT')}`);
    console.error(`   ${chalk.red('The command you entered is not valid.')}`);
    console.log(`   ${chalk.gray('Action:')} Type ${chalk.cyan('help')} to see the correct syntax.\n`);
    return;
  }

  console.error(`${logSymbols.error} ${chalk.bold.red(code)}`);
  console.error(`   ${chalk.red(message)}`);
}
