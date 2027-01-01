import { afterEach, describe, expect, it, vi } from 'vitest';
import { alertDatesError, datesHavePassed, decideAlert, percentBelowAverage, isSameAlert } from '@/lib/alerts/rules';
import { isValidPauseToken, pauseLinks } from '@/lib/alerts/pause-link';
import { generateSearchDates } from '@/lib/search/date-ranges';
import type { SearchResult } from '@/types/search';

const now = new Date('2026-12-31T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
const flight = (price: number, extra: Partial<SearchResult> = {}) =>
  ({ price, avg12m: null, dataSource: 'serpapi', ...extra }) as SearchResult;

describe('decideAlert', () => {
  it('emails about the cheapest flight at or under the target', () => {
    const d = decideAlert({ max_price: 400 }, [flight(410), flight(400), flight(450)], now);
    expect(d).toMatchObject({ kind: 'price', result: { price: 400 } });
  });

  it('emails about a price 30% or more below average, even above the target', () => {
    expect(decideAlert({ max_price: 400 }, [flight(700, { avg12m: 1000 })], now)).toMatchObject({ kind: 'deal', percentBelow: 30 });
    expect(decideAlert({ max_price: 400 }, [flight(750, { avg12m: 1000 })], now)).toBeNull();
  });

  it('never emails sample prices', () => {
    expect(decideAlert({ max_price: 400 }, [flight(100, { dataSource: 'demo' })], now)).toBeNull();
  });

  it('stays quiet for a week unless the price falls another 5%', () => {
    const alert = { max_price: 400, last_alerted_at: daysAgo(2), last_alerted_price: 300 };
    expect(decideAlert(alert, [flight(300)], now)).toBeNull();
    expect(decideAlert(alert, [flight(290)], now)).toBeNull();
    expect(decideAlert(alert, [flight(285)], now)).toMatchObject({ kind: 'price' });
    expect(decideAlert({ ...alert, last_alerted_at: daysAgo(7) }, [flight(300)], now)).toMatchObject({ kind: 'price' });
  });

  it('has no opinion on "below average" without an average', () => {
    expect(percentBelowAverage({ price: 100, avg12m: null })).toBeNull();
  });
});

describe('alert dates', () => {
  it('knows when custom dates are over', () => {
    expect(datesHavePassed({ max_price: 1, flexibility: 'custom', custom_date_end: '2026-12-30' }, now)).toBe(true);
    expect(datesHavePassed({ max_price: 1, flexibility: 'custom', custom_date_end: '2026-12-31' }, now)).toBe(false);
    expect(datesHavePassed({ max_price: 1, flexibility: 'summer', custom_date_end: '2020-01-01' }, now)).toBe(false);
  });

  it('rejects custom dates that are missing, reversed or past', () => {
    const custom = (customDateStart?: string, customDateEnd?: string) =>
      alertDatesError({ flexibility: 'custom', customDateStart, customDateEnd }, now);
    expect(custom()).toBeTruthy();
    expect(custom('2027-02-10', '2027-02-01')).toBeTruthy();
    expect(custom('2026-11-01', '2026-11-05')).toBeTruthy();
    expect(custom('2027-02-01', '2027-02-10')).toBeNull();
    expect(alertDatesError({ flexibility: 'anytime' }, now)).toBeNull();
  });
});

describe('custom search dates', () => {
  afterEach(() => vi.useRealTimers());
  const dates = (start: string, end: string) => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    return generateSearchDates('custom', start, end);
  };

  it('stay inside the dates chosen', () => {
    expect(dates('2027-02-03', '2027-02-17')).toEqual(['2027-02-09', '2027-02-16']);
  });
  it('search one exact date even when it is only days away', () => {
    expect(dates('2027-01-01', '2027-01-01')).toEqual(['2027-01-01']);
    expect(dates('2026-12-31', '2026-12-31')).toEqual(['2026-12-31']);
    expect(dates('2026-12-28', '2026-12-28')).toEqual([]);
  });
  it('use the chosen day when there is no Tuesday', () => {
    expect(dates('2027-02-11', '2027-02-11')).toEqual(['2027-02-11']);
  });
  it('accept dates stored as timestamps', () => {
    expect(dates('2027-02-03T00:00:00+00:00', '2027-02-17T00:00:00+00:00')).toEqual(['2027-02-09', '2027-02-16']);
  });
  it('are empty when the window is over or too soon to search', () => {
    expect(dates('2026-12-01', '2027-01-02')).toEqual([]);
  });
});

describe('pause links', () => {
  it('work only for the alert they were made for', () => {
    vi.stubEnv('CRON_SECRET', 's3cret');
    const token = new URL(pauseLinks('https://x.test', 'a1')!.page).searchParams.get('token')!;
    expect(isValidPauseToken('a1', token)).toBe(true);
    expect(isValidPauseToken('a2', token)).toBe(false);
    expect(isValidPauseToken('a1', '')).toBe(false);
  });
  it('are left out when there is no secret to sign them with', () => {
    vi.stubEnv('CRON_SECRET', '');
    expect(pauseLinks('https://x.test', 'a1')).toBeNull();
    expect(isValidPauseToken('a1', 'anything')).toBe(false);
  });
});

describe('isSameAlert', () => {
  const saved = { origin: 'JFK', destination: 'LHR', max_price: 400, flexibility: 'custom', custom_date_start: '2027-03-01T00:00:00+00:00', custom_date_end: '2027-03-31T00:00:00+00:00', trip_days: 7 };
  const again = { ...saved, custom_date_start: '2027-03-01', custom_date_end: '2027-03-31' };

  it('matches the same trip and price, however its dates are stored', () => {
    expect(isSameAlert(saved, again)).toBe(true);
  });

  it('tells apart a different price, trip length or date', () => {
    expect(isSameAlert(saved, { ...again, max_price: 350 })).toBe(false);
    expect(isSameAlert(saved, { ...again, trip_days: 10 })).toBe(false);
    expect(isSameAlert(saved, { ...again, custom_date_end: '2027-04-30' })).toBe(false);
  });
});
