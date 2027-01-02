import type { SearchResult } from '@/types/search';

const DAY_MS = 24 * 60 * 60 * 1000;

/** After an email, stay quiet this long unless the price falls again. */
export const QUIET_DAYS = 7;
/** A further drop of this share of the last emailed price is worth another email. */
export const FURTHER_DROP = 0.05;
/** Email about a price this far below the route's average, even above the person's target. */
export const DEAL_PERCENT_BELOW = 30;

export interface AlertState {
  max_price: number;
  flexibility?: string | null;
  custom_date_end?: string | null;
  last_alerted_at?: string | null;
  last_alerted_price?: number | null;
}

export type AlertDecision =
  | { kind: 'price'; result: SearchResult }
  | { kind: 'deal'; result: SearchResult; percentBelow: number }
  | null;

/** How far a price is below the route's average, in whole percent. Null when there is no average. */
export function percentBelowAverage(result: Pick<SearchResult, 'price' | 'avg12m'>): number | null {
  if (!result.avg12m || result.avg12m <= 0) return null;
  return Math.round((1 - result.price / result.avg12m) * 100);
}

/** True when the last travel date the person chose has gone by. */
export function datesHavePassed(alert: AlertState, now = new Date()): boolean {
  if (alert.flexibility !== 'custom' || !alert.custom_date_end) return false;
  return alert.custom_date_end.slice(0, 10) < now.toISOString().slice(0, 10);
}

function isNews(alert: AlertState, price: number, now: Date): boolean {
  if (!alert.last_alerted_at || alert.last_alerted_price == null) return true;
  const elapsed = now.getTime() - new Date(alert.last_alerted_at).getTime();
  if (elapsed >= QUIET_DAYS * DAY_MS) return true;
  return price <= Number(alert.last_alerted_price) * (1 - FURTHER_DROP);
}

/** Decides whether today's results are worth an email, and about which flight. */
export function decideAlert(alert: AlertState, results: SearchResult[], now = new Date()): AlertDecision {
  // Sample prices are made up, so they must never reach someone's inbox.
  const real = results.filter((r) => r.dataSource !== 'demo');
  if (real.length === 0) return null;

  const cheapest = real.reduce((a, b) => (b.price < a.price ? b : a));
  if (cheapest.price <= Number(alert.max_price)) {
    return isNews(alert, cheapest.price, now) ? { kind: 'price', result: cheapest } : null;
  }

  let deal: { result: SearchResult; percentBelow: number } | null = null;
  for (const result of real) {
    const percentBelow = percentBelowAverage(result);
    if (percentBelow === null || percentBelow < DEAL_PERCENT_BELOW) continue;
    if (!deal || percentBelow > deal.percentBelow) deal = { result, percentBelow };
  }
  return deal && isNews(alert, deal.result.price, now) ? { kind: 'deal', ...deal } : null;
}

type CheckTimes = {
  created_at?: string;
  last_checked_at?: string | null;
  last_attempted_at?: string | null;
};

/** When an alert last had a turn. A new one has waited since it was made, so it can't jump ahead. */
export function waitingSince(alert: CheckTimes): string {
  return alert.last_attempted_at ?? alert.last_checked_at ?? alert.created_at ?? '';
}

/** True when the last check was started but no prices came back. */
export function lastCheckFailed({ last_attempted_at: started, last_checked_at: checked }: CheckTimes): boolean {
  return Boolean(started) && (!checked || Date.parse(checked) < Date.parse(started!));
}

interface AlertTrip {
  origin: string;
  destination: string;
  max_price: number;
  flexibility?: string | null;
  custom_date_start?: string | null;
  custom_date_end?: string | null;
  trip_days?: number | null;
}

/** True when two alerts would watch the same trip at the same price. Dates may come back as timestamps. */
export function isSameAlert(a: AlertTrip, b: AlertTrip): boolean {
  return tripKey(a) === tripKey(b) && Number(a.max_price) === Number(b.max_price);
}

/** The same for every alert that one search can answer. */
export function tripKey(alert: Omit<AlertTrip, 'max_price'>): string {
  return JSON.stringify([
    alert.origin, alert.destination, alert.flexibility ?? 'anytime', alert.trip_days ?? null,
    alert.custom_date_start?.slice(0, 10) ?? null, alert.custom_date_end?.slice(0, 10) ?? null,
  ]);
}

const FLEXIBILITIES = ['anytime', 'spring', 'summer', 'fall', 'winter', 'custom'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns what is wrong with an alert's dates, or null when they can be searched. */
export function alertDatesError(
  input: { flexibility?: string | null; customDateStart?: string | null; customDateEnd?: string | null },
  now = new Date(),
): string | null {
  if (!input.flexibility) return null;
  if (!FLEXIBILITIES.includes(input.flexibility)) return 'Choose when you want to travel';
  if (input.flexibility !== 'custom') return null;
  const { customDateStart: start, customDateEnd: end } = input;
  if (!start || !end || !ISO_DATE.test(start) || !ISO_DATE.test(end)) return 'Choose a start and end date';
  if (end < start) return 'The end date must be on or after the start date';
  if (end < now.toISOString().slice(0, 10)) return 'Those dates have already passed';
  return null;
}
