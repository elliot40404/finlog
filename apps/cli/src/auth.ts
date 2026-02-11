import { request } from './network.js';
import { setAuthToken, getAuthToken } from './config.js';
import logSymbols from 'log-symbols';
import chalk from 'chalk';
import ora from 'ora';

export async function login(shouldExit = true) {
  const spinner = ora('Starting login...').start();

  try {
    const { requestId, userCode, verificationUrl } = (await request('/auth/cli/start', {
      method: 'POST',
    })) as { requestId: string; userCode: string; verificationUrl: string };

    spinner.stop();

    console.log(`\n${logSymbols.info} Open this URL to sign in:`);
    console.log(chalk.cyan.underline(verificationUrl));
    console.log(`\n${logSymbols.info} Enter code: ${chalk.bold.yellow(userCode)}\n`);

    const pollSpinner = ora('Waiting for verification...').start();

    // Poll for status
    return new Promise<void>((resolve, reject) => {
      const poll = async () => {
        try {
          const result = (await request(`/auth/cli/status?request_id=${requestId}`)) as {
            status: string;
            token?: string;
          };

          if (result.status === 'approved' && result.token) {
            pollSpinner.stop();
            setAuthToken(result.token);
            console.log(`${logSymbols.success} ${chalk.green('Successfully logged in!')}`);
            if (shouldExit) process.exit(0);
            resolve();
          } else if (result.status === 'expired') {
            pollSpinner.fail('Login request expired. Please try again.');
            if (shouldExit) process.exit(1);
            reject(new Error('Expired'));
          } else {
            // Continue polling
            setTimeout(poll, 2000);
          }
        } catch (err) {
          pollSpinner.fail('Error during login polling.');
          if (shouldExit) process.exit(1);
          reject(err);
        }
      };

      poll();
    });
  } catch (err) {
    spinner.fail('Failed to start login flow.');
    if (shouldExit) process.exit(1);
    throw err;
  }
}

export function logout() {
  setAuthToken('');
  console.log(`${logSymbols.success} Logged out.`);
}

export async function whoami() {

  const token = getAuthToken();

  if (!token) {

    console.log(chalk.yellow('Not logged in.'));

    return;

  }



  try {

    const result = (await request('/meta/user')) as { user: { email: string; name?: string; id: string } };

    const userInfo = result.user.name

      ? `${chalk.bold.cyan(result.user.name)} (${chalk.cyan(result.user.email)})`

      : chalk.bold.cyan(result.user.email);



    console.log(`${logSymbols.info} Logged in as: ${userInfo}`);

    console.log(chalk.gray(`User ID: ${result.user.id}`));

  } catch {

    console.log(chalk.red('Error fetching user info. Your session might be invalid.'));

  }

}
