export interface DateRange {
  start: string; // YYYY-MM-DD
  end: string;
  month: string; // YYYY-MM (for API calls)
}

const SEASONS = {
  spring: [3, 4, 5],   // March, April, May
  summer: [6, 7, 8],   // June, July, August
  fall: [9, 10, 11],   // September, October, November
  winter: [12, 1, 2],  // December, January, February
};

/**
 * Generates weekly departure dates (Tuesdays) across the full flexibility window.
 * Tuesdays are typically the cheapest day to fly.
 */
export function generateSearchDates(
  flexibility: string,
  customDateStart?: string,
  customDateEnd?: string,
  intervalDays = 7
): string[] {
  const window = getSearchWindow(flexibility, customDateStart, customDateEnd);
  if (!window) return [];
  const start = new Date(window.start + 'T00:00:00');
  const rangeEnd = new Date(window.end + 'T00:00:00');

  // Snap forward to nearest Tuesday (day 2)
  const daysUntilTue = (2 - start.getDay() + 7) % 7;
  const tuesday = new Date(start);
  tuesday.setDate(start.getDate() + (daysUntilTue === 0 && !window.isCustom ? 7 : daysUntilTue));
  // A short custom window may hold no Tuesday, so fall back to its first day
  if (!window.isCustom || tuesday <= rangeEnd) start.setTime(tuesday.getTime());

  const dates: string[] = [];
  const cur = new Date(start);
  while (cur <= rangeEnd) {
    dates.push(cur.toISOString().split('T')[0]);
    cur.setDate(cur.getDate() + intervalDays);
  }
  return dates;
}

/** True when someone chose one exact day to leave, so no other day will do. */
export function isExactDate(flexibility: string, customDateStart?: string, customDateEnd?: string): boolean {
  return flexibility === 'custom' && !!customDateStart && customDateStart.slice(0, 10) === customDateEnd?.slice(0, 10);
}

/** The first and last day someone could leave, or null when there are no dates to search. */
export function getSearchWindow(
  flexibility: string,
  customDateStart?: string,
  customDateEnd?: string
): { start: string; end: string; isCustom: boolean } | null {
  const ranges = getDateRanges(flexibility, customDateStart, customDateEnd);
  if (!ranges.length) return null;

  // Custom dates are searched exactly as chosen. Their ranges are whole months, so they
  // would otherwise include days the person cannot travel. A database may return them as
  // timestamps, so only the date part is used.
  const isCustom = flexibility === 'custom' && !!customDateStart && !!customDateEnd;
  const start = isCustom ? customDateStart.slice(0, 10) : ranges[0].start;
  const end = isCustom ? customDateEnd.slice(0, 10) : ranges[ranges.length - 1].end;

  // Must be at least 3 days out, unless one exact date was chosen: that date is what they asked
  // for. The server's clock is UTC, where it can already be tomorrow for them, hence yesterday.
  const lead = isExactDate(flexibility, customDateStart, customDateEnd) ? daysFromToday(-1) : daysFromToday(3);
  return { start: start > lead ? start : lead, end, isCustom };
}

export function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

export function getDateRanges(
  flexibility: string,
  customStart?: string,
  customEnd?: string
): DateRange[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // 1-indexed

  if (flexibility === 'custom' && customStart && customEnd) {
    const start = new Date(customStart);
    const end = new Date(customEnd);
    const ranges: DateRange[] = [];

    const current = new Date(start.getFullYear(), start.getMonth(), 1);
    while (current <= end) {
      const year = current.getFullYear();
      const month = current.getMonth() + 1;
      ranges.push({
        start: `${year}-${String(month).padStart(2, '0')}-01`,
        end: new Date(year, month, 0).toISOString().split('T')[0],
        month: `${year}-${String(month).padStart(2, '0')}`,
      });
      current.setMonth(current.getMonth() + 1);
    }
    return ranges;
  }

  if (flexibility === 'anytime') {
    // This month and the next 11
    const ranges: DateRange[] = [];
    for (let i = 0; i < 12; i++) {
      let month = currentMonth + i;
      let year = currentYear;
      if (month > 12) {
        month -= 12;
        year += 1;
      }
      ranges.push({
        start: `${year}-${String(month).padStart(2, '0')}-01`,
        end: new Date(year, month, 0).toISOString().split('T')[0],
        month: `${year}-${String(month).padStart(2, '0')}`,
      });
    }
    return ranges;
  }

  // Season-based
  const seasonMonths = SEASONS[flexibility as keyof typeof SEASONS] || SEASONS.spring;

  // Anchor the year off the LAST month of the season so all months stay consistent.
  // Using the first month breaks when searched mid-season (e.g. June 22 with summer:
  // firstMonth===currentMonth && day>15 → June→2027, but July/Aug stay 2026, inverting
  // the range and generating zero dates). The last month never has this issue.
  const lastSeasonMonth = seasonMonths[seasonMonths.length - 1];
  const baseYear = lastSeasonMonth < currentMonth ? currentYear + 1 : currentYear;

  const ranges: DateRange[] = [];
  for (const month of seasonMonths) {
    // Winter spans a year boundary: Dec belongs to the year before Jan/Feb
    const year = (flexibility === 'winter' && month === 12) ? baseYear - 1 : baseYear;
    ranges.push({
      start: `${year}-${String(month).padStart(2, '0')}-01`,
      end: new Date(year, month, 0).toISOString().split('T')[0],
      month: `${year}-${String(month).padStart(2, '0')}`,
    });
  }

  // Extend ±2 weeks around the season edges
  if (ranges.length > 0) {
    const firstStart = new Date(ranges[0].start + 'T00:00:00');
    firstStart.setDate(firstStart.getDate() - 14);
    ranges[0] = { ...ranges[0], start: firstStart.toISOString().split('T')[0] };

    const lastEnd = new Date(ranges[ranges.length - 1].end + 'T00:00:00');
    lastEnd.setDate(lastEnd.getDate() + 14);
    ranges[ranges.length - 1] = { ...ranges[ranges.length - 1], end: lastEnd.toISOString().split('T')[0] };
  }

  return ranges;
}
