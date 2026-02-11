import readline from 'readline';
import chalk from 'chalk';
import { renderResult, renderError } from './command.js';
import { listTransactions } from './list.js';
import { showSummary } from './summary.js';
import { request } from './network.js';
import { v7 as uuidv7 } from 'uuid';
import { loadHistory, saveHistory } from './history.js';
import { getRange } from './time.js';
import { parseListQuery } from './parser.js';
import enquirer from 'enquirer';
import { CommandResponse, AwaitingConfirmationResponse } from './types.js';
import { fetchUserMetadata, getCachedMetadata } from './meta.js';
import { login, logout, whoami } from './auth.js';
import { setApiUrl, clearConfig } from './config.js';

export function startRepl(): Promise<void> {
  return new Promise((resolve) => {
    const savedHistory = loadHistory();

    const completer = (line: string) => {
      const meta = getCachedMetadata();
      const parts = line.split(/\s+/);
      const lastPart = parts[parts.length - 1];
      const isCommandStart = parts.length === 1;

      let suggestions: string[] = [];

      if (isCommandStart) {
        const commands = [
          'add ',
          'rm ',
          'list ',
          'summary ',
          'category ',
          'tag ',
          'help ',
          'tags-list',
          'login',
          'logout',
          'whoami',
          'exit',
          'quit',
        ];
        suggestions = commands.filter((c) => c.startsWith(lastPart));
      } else {
        const firstPart = parts[0].toLowerCase();

        if (firstPart === 'category' || firstPart === 'cat') {
          suggestions = meta.categories.map((c) => `${c} `);
          suggestions.push(...meta.recentIds.map((id) => `${id} `));
        } else if (firstPart === 'tag') {
          suggestions = meta.tags.map((t) => `${t} `);
          suggestions.push(...meta.recentIds.map((id) => `${id} `));
        } else if (firstPart === 'list') {
          const flags = [
            '--action ',
            '--search ',
            '--min ',
            '--max ',
            '-n ',
            '--sort-by ',
            '--sort-order ',
            'cat:',
            'tag:',
          ];
          suggestions = flags;
          if (lastPart.startsWith('cat:')) {
            suggestions = meta.categories.map((c) => `cat:${c} `);
          } else if (lastPart.startsWith('tag:')) {
            suggestions = meta.tags.map((t) => `tag:${t} `);
          }
        } else if (line.includes('.')) {
          const dots = line.split('.');
          const segmentCount = dots.length;
          if (segmentCount === 2) {
            suggestions = meta.categories.map((c) => `${c} `);
          } else if (segmentCount === 3) {
            suggestions = meta.tags.map((t) => `${t} `);
          }
        }

        if (lastPart.length > 0 && /^[0-9a-f]+$/.test(lastPart)) {
          suggestions.push(...meta.recentIds.map((id) => `${id} `));
        }

        suggestions = suggestions.filter((s) => s.startsWith(lastPart));
      }

      return [suggestions.length ? suggestions : [], lastPart];
    };

    let rl = createInterface();

    function createInterface() {
      const instance = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        prompt: chalk.cyan('finlog> '),
        terminal: true,
        historySize: 1000,
        completer,
      });

      // @ts-expect-error - history is internal but writable
      instance.history = [...savedHistory].reverse();
      return instance;
    }

    console.log(chalk.bold.blue('\nFinlog Interactive REPL'));
    console.log(
      chalk.gray('Type "help" for a list of commands, or "help <command>" for details.\n')
    );

    fetchUserMetadata();
    rl.prompt();

    const processCommand = async (
      input: string,
      confirmedTags?: string[],
      confirmedCategory?: string
    ) => {
      try {
        const result = (await request('/command', {
          method: 'POST',
          body: JSON.stringify({
            command_id: uuidv7(),
            input,
            context: {},
            confirmedTags,
            confirmedCategory,
          }),
        })) as CommandResponse;

        // 1. Handle Metadata Confirmation
        if ('type' in result && result.type === 'awaiting_confirmation') {
          // Close RL temporarily for interactive prompts
          rl.close();

          const awaiting = result as AwaitingConfirmationResponse;
          const finalTags = [...awaiting.data.knownTags];
          let finalCategory = awaiting.data.knownCategory;

          for (const suggestion of awaiting.data.suggestions) {
            console.log(
              chalk.yellow(
                `\n${suggestion.type === 'tag' ? 'Tag' : 'Category'} "${suggestion.original}" is new.`
              )
            );

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const prompt = new (enquirer as any).Select({
              name: 'action',
              message: 'What would you like to do?',
              choices: [
                {
                  name: 'create',
                  message: `Create new ${suggestion.type} "${suggestion.original}"`,
                },
                ...suggestion.matches.map((m: string) => ({
                  name: `use:${m}`,
                  message: `Use existing ${suggestion.type} "${m}"`,
                })),
                { name: 'skip', message: `Skip this ${suggestion.type}` },
              ],
            });

            const action = (await prompt.run()) as string;

            if (suggestion.type === 'category') {
              if (action === 'create') finalCategory = suggestion.original;
              else if (action.startsWith('use:')) finalCategory = action.split(':')[1];
            } else {
              if (action === 'create') finalTags.push(suggestion.original);
              else if (action.startsWith('use:')) finalTags.push(action.split(':')[1]);
            }
          }

          // Restore RL
          rl = createInterface();
          setupListeners();

          return processCommand(input, finalTags, finalCategory);
        }

        renderResult(result);
        fetchUserMetadata();
      } catch (err: unknown) {
        const error = err as { status?: number };
        if (error.status === 401 && input.startsWith('help')) {
          try {
            const topic = input.split(' ')[1] || '';
            const publicResult = (await request(`/help?topic=${topic}`)) as CommandResponse;
            renderResult(publicResult);
            return;
          } catch {
            // Fall through to original error
          }
        }
        renderError(err);
      }
    };

    function setupListeners() {
      rl.on('line', async (line) => {
        const input = line.trim();
        if (!input) {
          rl.prompt();
          return;
        }

        const lowerInput = input.toLowerCase();
        const parts = lowerInput.split(/\s+/);

        if (['exit', 'quit'].includes(lowerInput)) {
          rl.close();
          console.log(chalk.blue('\nGoodbye!'));
          resolve();
          return;
        }

        // Help Detection
        if (parts.includes('help') || parts.includes('/help')) {
          if (parts.length === 1) {
            console.log(chalk.bold('\nAvailable Commands:'));
            [
              { syntax: 'add <amount> <desc>', desc: 'Log income' },
              { syntax: 'rm <amount> <desc>', desc: 'Log an expense' },
              { syntax: '<amount> <desc>', desc: 'Implicit expense' },
              { syntax: 'list', desc: 'List transactions' },
              { syntax: 'summary', desc: 'Financial snapshot' },
              { syntax: 'category', desc: 'Manage categories' },
              { syntax: 'tag', desc: 'Manage tags' },
              { syntax: 'login', desc: 'Log in' },
              { syntax: 'logout', desc: 'Log out' },
              { syntax: 'whoami', desc: 'Current user info' },
              { syntax: 'init', desc: 'Initialize CLI setup' },
              { syntax: 'config', desc: 'Manage CLI settings' },
              { syntax: 'help <command>', desc: 'Detailed command help' },
              { syntax: 'exit / quit', desc: 'Leave the REPL' },
            ].forEach((cmd) => console.log(`  ${chalk.cyan(cmd.syntax.padEnd(22))} ${cmd.desc}`));
            console.log();
            rl.prompt();
            return;
          }
          const topic = parts.filter((p) => p !== 'help' && p !== '/help')[0];

          if (topic === 'config') {
            console.log(chalk.bold('\nConfig Usage:'));
            console.log(`  ${chalk.cyan('config set-url <url>')}   Set backend API URL`);
            console.log(`  ${chalk.cyan('config reset')}           Clear all local settings\n`);
            rl.prompt();
            return;
          }

          saveHistory(input);
          await processCommand(`help ${topic}`);
          rl.prompt();
          return;
        }

        // Auth
        if (lowerInput === 'login') {
          await login(false); // Don't exit process
          rl.prompt();
          return;
        }
        if (lowerInput === 'logout') {
          logout();
          rl.prompt();
          return;
        }
        if (lowerInput === 'whoami') {
          await whoami();
          rl.prompt();
          return;
        }

        // Init (Local)
        if (lowerInput === 'init') {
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
          rl.prompt();
          return;
        }

        // Config (Local)
        if (lowerInput.startsWith('config')) {
          const configParts = input.split(/\s+/);
          const subCommand = configParts[1]?.toLowerCase();

          if (subCommand === 'set-url' && configParts[2]) {
            setApiUrl(configParts[2]);
            console.log(`${chalk.green('API URL set to:')} ${configParts[2]}`);
          } else if (subCommand === 'reset') {
            clearConfig();
            console.log(chalk.yellow('Configuration cleared.'));
          } else {
            console.log(chalk.bold('\nConfig Usage:'));
            console.log(`  ${chalk.cyan('config set-url <url>')}   Set backend API URL`);
            console.log(`  ${chalk.cyan('config reset')}           Clear all local settings\n`);
          }
          rl.prompt();
          return;
        }

        // Summary
        if (lowerInput.startsWith('summary')) {
          saveHistory(input);
          const range = parts.slice(1).join(' ') || 'today';
          const dates = getRange(range);
          await showSummary({
            startDate: dates.start,
            endDate: dates.end,
            label: `Summary for ${range}`,
          });
          rl.prompt();
          return;
        }

        // List
        if (lowerInput.startsWith('list')) {
          saveHistory(input);
          await listTransactions(parseListQuery(parts));
          rl.prompt();
          return;
        }

        // Default
        saveHistory(input);
        await processCommand(input);
        rl.prompt();
      });

      rl.on('SIGINT', () => {
        rl.close();
        console.log(chalk.blue('\nGoodbye!'));
        resolve();
      });
    }

    setupListeners();
  });
}
