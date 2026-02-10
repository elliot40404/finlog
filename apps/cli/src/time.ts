export function getRange(keyword: string): { start?: Date; end?: Date } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const kw = keyword.toLowerCase();

  switch (kw) {
    case 'today':
      return { start: today, end: now };

    case 'yesterday': {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const endOfYesterday = new Date(today);
      endOfYesterday.setMilliseconds(-1);
      return { start: yesterday, end: endOfYesterday };
    }

    case 'week':
    case 'this week': {
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1);
      const startOfWeek = new Date(today.setDate(diff));
      return { start: startOfWeek, end: now };
    }

    case 'last week': {
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1) - 7;
      const startOfLastWeek = new Date(new Date(today).setDate(diff));
      const endOfLastWeek = new Date(startOfLastWeek);
      endOfLastWeek.setDate(endOfLastWeek.getDate() + 7);
      endOfLastWeek.setMilliseconds(-1);
      return { start: startOfLastWeek, end: endOfLastWeek };
    }

    case 'month':
    case 'this month': {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: startOfMonth, end: now };
    }

    case 'last month': {
      const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { start: startOfLastMonth, end: endOfLastMonth };
    }

    case 'year':
    case 'this year': {
      const startOfYear = new Date(now.getFullYear(), 0, 1);
      return { start: startOfYear, end: now };
    }

    case 'last year': {
      const startOfLastYear = new Date(now.getFullYear() - 1, 0, 1);
      const endOfLastYear = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
      return { start: startOfLastYear, end: endOfLastYear };
    }

    default: {
      // Check for "last N days"
      const daysMatch = kw.match(/last (\d+) days/);
      if (daysMatch) {
        const days = parseInt(daysMatch[1]);
        const start = new Date(now);
        start.setDate(start.getDate() - days);
        return { start, end: now };
      }

      // Check for "last N years"
      const yearsMatch = kw.match(/last (\d+) years/);
      if (yearsMatch) {
        const years = parseInt(yearsMatch[1]);
        const start = new Date(now.getFullYear() - years, now.getMonth(), now.getDate());
        return { start, end: now };
      }

      // Check for "last N months"
      const monthsMatch = kw.match(/last (\d+) months/);
      if (monthsMatch) {
        const months = parseInt(monthsMatch[1]);
        const start = new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
        return { start, end: now };
      }

      return {};
    }
  }
}
