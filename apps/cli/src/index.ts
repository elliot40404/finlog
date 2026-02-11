#!/usr/bin/env node
import { Command } from 'commander';
import { startRepl } from './repl.js';
import { executeSingleCommand } from './command.js';
import { login, logout, whoami } from './auth.js';
import { setApiUrl, clearConfig, isInitialized } from './config.js';
import { listTransactions } from './list.js';
import { showSummary } from './summary.js';
import { getRange } from './time.js';
import { parseListQuery } from './parser.js';
import chalk from 'chalk';
import enquirer from 'enquirer';

const program = new Command();

program.name('finlog').description('Pure financial logging CLI').version('1.0.0');

// Init
program
  .command('init')
  .description('Initialize the CLI and configure the API URL')
  .action(async () => {
    console.log(chalk.bold.blue('\nWelcome to Finlog! Let\'s get you set up.\n'));
    
    const response = await enquirer.prompt<{ url: string }>({
      type: 'input',
      name: 'url',
      message: 'What is your Finlog API URL?',
      initial: 'http://localhost:8787'
    });

    setApiUrl(response.url);
    console.log(chalk.green('\n✔ API URL configured successfully!'));
    console.log(`Next step: Run ${chalk.cyan('finlog login')} to authenticate.\n`);
  });

// List
program
  .command('list')
  .description('List and filter transactions')
  .argument('[query...]', 'Natural language filters (e.g., "expenses this week")')
  .option('-a, --action <type>', 'Filter by action (income/expense)')
  .option('-s, --search <term>', 'Search descriptions')
  .option('-c, --category <name>', 'Filter by category')
  .option(
    '-t, --tag <name>',
    'Filter by tag (can be used multiple times)',
    (val, memo: string[]) => {
      memo.push(val);
      return memo;
    },
    []
  )
  .option('--min <amount>', 'Minimum amount', parseFloat)
  .option('--max <amount>', 'Maximum amount', parseFloat)
  .option('-n, --limit <number>', 'Number of items to show', parseInt)
  .option('--sort-by <field>', 'Sort by field (occurredAt, amount, createdAt)')
  .option('--sort-order <order>', 'Sort order (asc, desc)')
  .action(async (query, options) => {
    // 1. Check if user wants detailed help
    if (query && (query.includes('help') || query.includes('/help'))) {
      return executeSingleCommand('help list');
    }

    // 2. Parse natural query if present
    const queryOptions = query ? parseListQuery(query) : {};

    // 3. Map Explicit flags to internal names
    const explicitOptions: Record<string, unknown> = {};
    if (options.action) explicitOptions.action = options.action;
    if (options.search) explicitOptions.search = options.search;
    if (options.min !== undefined) explicitOptions.minAmount = options.min;
    if (options.max !== undefined) explicitOptions.maxAmount = options.max;
    if (options.category) explicitOptions.category = options.category;
    if (options.tag && options.tag.length > 0) explicitOptions.tags = options.tag;
    if (options.limit !== undefined) explicitOptions.limit = options.limit;
    if (options.sortBy) explicitOptions.sortBy = options.sortBy;
    if (options.sortOrder) explicitOptions.sortOrder = options.sortOrder;

    // 4. Merge (flags take priority)
    const finalOptions = {
      ...queryOptions,
      ...explicitOptions,
    };

    await listTransactions(finalOptions);
  });

// Summary
program
  .command('summary')
  .description('Show financial summary for a period')
  .argument('[range...]', 'Time range (today, week, month, last 3 days, etc.)', 'today')
  .action(async (rangeParts) => {
    const range = Array.isArray(rangeParts) ? rangeParts.join(' ') : rangeParts;

    // Check for help
    if (range.includes('help')) {
      return executeSingleCommand('help summary');
    }

    const dates = getRange(range);
    await showSummary({
      startDate: dates.start,
      endDate: dates.end,
      label: `Summary for ${range}`,
    });
  });

// Category/Tag (Mapped to single command handler)
program
  .command('category')
  .description('Update category of a transaction')
  .argument('<args...>', 'Category name and optional ID')
  .action(async (args) => {
    await executeSingleCommand(`category ${args.join(' ')}`);
  });

program
  .command('tag')
  .description('Update tags of a transaction')
  .argument('<args...>', 'Tags and optional ID')
  .action(async (args) => {
    await executeSingleCommand(`tag ${args.join(' ')}`);
  });

// Auth
program.command('login').description('Login to Finlog via browser').action(login);
program.command('logout').description('Logout and clear local token').action(logout);
program.command('whoami').description('Show current user info').action(whoami);

// Config
const config = program
  .command('config')
  .description('Manage CLI configuration (API URL, reset settings)');
config
  .command('set-url <url>')
  .description('Set the backend API URL')
  .action((url) => {
    setApiUrl(url);
    console.log(`${chalk.green('API URL set to:')} ${url}`);
  });
config
  .command('reset')
  .description('Reset all CLI configuration')
  .action(() => {
    clearConfig();
    console.log(chalk.yellow('Configuration cleared.'));
  });

// Single command mode (catch-all for finance commands and slash commands)
program.argument('[command...]', 'Financial command to execute').action(async (args) => {
  if (args.length === 0) {
    if (!isInitialized()) {
      console.log(chalk.yellow('\nFinlog is not yet configured.'));
      console.log(`Please run ${chalk.bold.cyan('finlog init')} to get started!\n`);
      return;
    }
    await startRepl();
  } else {
    const input = args.join(' ');
    // Allow 'help' and 'init' even if not initialized
    if (!isInitialized() && !input.startsWith('help') && !input.startsWith('init')) {
      console.log(chalk.yellow('\nFinlog is not yet configured.'));
      console.log(`Please run ${chalk.bold.cyan('finlog init')} to get started!\n`);
      return;
    }
    await executeSingleCommand(input);
  }
});

program.parse(process.argv);
