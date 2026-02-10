import { getRange } from './time.js';

export interface ListOptions {
  limit: number;
  offset: number;
  action?: string;
  search?: string;
  minAmount?: number;
  maxAmount?: number;
  startDate?: Date;
  endDate?: Date;
  sortBy?: string;
  sortOrder?: string;
  category?: string;
  tags?: string[];
}

export function parseListQuery(parts: string[]): ListOptions {
  const options: ListOptions = { limit: 5, offset: 0 };
  const searchTerms: string[] = [];

  const inputStr = parts.join(' ').toLowerCase();

  // Time Range detection
  const timeKeywords = ['today', 'yesterday', 'this week', 'last week', 'this month', 'last month'];
  for (const kw of timeKeywords) {
    if (inputStr.includes(kw)) {
      const range = getRange(kw);
      options.startDate = range.start;
      options.endDate = range.end;
    }
  }

  // Regex for "last N days/months/years"
  const daysMatch = inputStr.match(/last (\d+) days/);
  if (daysMatch) {
    const range = getRange(daysMatch[0]);
    options.startDate = range.start;
    options.endDate = range.end;
  }

  const monthsMatch = inputStr.match(/last (\d+) months/);
  if (monthsMatch) {
    const range = getRange(monthsMatch[0]);
    options.startDate = range.start;
    options.endDate = range.end;
  }

  // Part-by-part parsing
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].toLowerCase();

    // Skip time range noise
    if (
      timeKeywords.some((kw) => kw.includes(part)) ||
      part === 'last' ||
      part === 'days' ||
      part === 'months' ||
      part === 'years'
    )
      continue;

    if (part.includes(':')) {
      const [key, value] = part.split(':');
      if (key === 'min') options.minAmount = parseFloat(value);
      else if (key === 'max') options.maxAmount = parseFloat(value);
      else if (key === 'n' || key === 'limit') options.limit = parseInt(value);
      else if (key === 'action' || key === 'a') {
        if (value === 'e' || value === 'expense' || value === 'expenses')
          options.action = 'expense';
        else if (value === 'i' || value === 'income') options.action = 'income';
        else options.action = value;
      } else if (key === 'sort') options.sortBy = value;
      else if (key === 'order') options.sortOrder = value;
      else if (key === 'cat' || key === 'category') options.category = value;
      else if (key === 'tag') {
        if (!options.tags) options.tags = [];
        options.tags.push(value);
      }
    } else if (part === 'expenses') {
      options.action = 'expense';
    } else if (part === 'income') {
      options.action = 'income';
    } else if (part !== 'list') {
      searchTerms.push(parts[i]);
    }
  }

  if (searchTerms.length > 0) {
    options.search = searchTerms.join(' ');
  }

  return options;
}
