import fs from 'fs';
import path from 'path';
import os from 'os';

const HISTORY_FILE = '.finlog_history';

export function getHistoryPath() {
  return path.join(os.homedir(), HISTORY_FILE);
}

export function loadHistory(): string[] {
  try {
    const historyPath = getHistoryPath();
    if (fs.existsSync(historyPath)) {
      return fs.readFileSync(historyPath, 'utf8').split('\n').filter(Boolean);
    }
  } catch {
    // Ignore history load errors
  }
  return [];
}

export function saveHistory(line: string) {
  try {
    const historyPath = getHistoryPath();
    fs.appendFileSync(historyPath, `${line}\n`);
  } catch {
    // Ignore history save errors
  }
}
