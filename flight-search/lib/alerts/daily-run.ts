import { datesHavePassed, decideAlert, tripKey, waitingSince } from './rules';
import { resolveDestination } from '../geo/resolve-destination';
import { sendAlertEmail } from '../resend/send-alert-email';
import { orchestrateSearch, type SearchCoverage } from '../search/orchestrator';
import { ALERT_LOOKUPS_PER_RUN, alertCheckCost, dayNumber, MAX_ALERTS_PER_PERSON } from '../search/search-budget';
import {
  claimChecks, getActiveAlerts, getConfirmedEmail, markAlerted, recordChecked, type PriceAlert,
} from '../supabase/alerts';
import type { SearchParams } from '@/types/search';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
/** Trips checked side by side. */
const AT_ONCE = 3;
/** A search can take 50 seconds, and Vercel stops the run at 300. */
const STOP_STARTING_MS = 220_000;

/** Alerts for the same trip, which one search answers. */
interface Group {
  alerts: PriceAlert[];
  cost: number;
}

type Claimed = { alert: PriceAlert; email: string }[];

export interface RunReport {
  checked: number;
  lookups: number;
  results: { id: string; status: string }[];
  /** What the owner should hear about, such as "No prices came back for JFK to LHR". */
  problems: string[];
}

function inCooldown(alert: PriceAlert): boolean {
  return Boolean(alert.last_alerted_at) && Date.now() - Date.parse(alert.last_alerted_at!) <= ONE_DAY_MS;
}

/** Longest wait first. */
function inCheckOrder(alerts: PriceAlert[], today: number): PriceAlert[] {
  if (alerts.length && alerts[0].last_checked_at === undefined) {
    // Without migration 0002 there are no check times, so the starting point moves daily instead.
    const offset = today % alerts.length;
    return [...alerts.slice(offset), ...alerts.slice(0, offset)];
  }
  return [...alerts].sort((a, b) => Date.parse(waitingSince(a) || '1970-01-01') - Date.parse(waitingSince(b) || '1970-01-01'));
}

const routeOf = ({ alerts: [alert] }: { alerts: PriceAlert[] }) => `${alert.origin} to ${alert.destination}`;

/** Runs `work` on every item, a few at a time. */
async function eachOf<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  }));
}

/** Checks as many alerts as the day's lookups allow, and emails people about prices worth knowing. */
export async function runDailyChecks(): Promise<RunReport> {
  const startedAt = Date.now();
  const today = dayNumber();
  const status = new Map<string, string>();
  const problems: string[] = [];
  const failed: { group: Group; claimed: Claimed }[] = [];
  const emails = new Map<string, Promise<string | null>>();
  let lookups = 0;
  let outOfTime = 0;

  const mark = (alerts: PriceAlert[], text: string) => alerts.forEach((alert) => status.set(alert.id!, text));
  const hasTime = () => Date.now() - startedAt < STOP_STARTING_MS;

  const alerts = await getActiveAlerts();
  const groups = await groupAlerts(alerts, today, mark);

  /** Who to email. Alerts only start once their owner has confirmed the address. */
  async function confirmedOf(group: Group): Promise<Claimed> {
    const owned = await Promise.all(group.alerts.map(async (alert) => {
      if (!alert.user_id) return null;
      if (!emails.has(alert.user_id)) emails.set(alert.user_id, getConfirmedEmail(alert.user_id));
      const email = await emails.get(alert.user_id)!;
      return email ? { alert, email } : null;
    }));
    mark(group.alerts.filter((_, i) => !owned[i]), 'skipped (email not confirmed)');
    return owned.filter((entry) => entry !== null);
  }

  async function checkGroup(group: Group) {
    try {
      const confirmed = await confirmedOf(group);
      if (!confirmed.length) return;
      const waiting = confirmed.map(({ alert }) => alert);
      if (!hasTime()) {
        outOfTime += waiting.length;
        return mark(waiting, 'deferred (out of time)');
      }
      if (lookups + group.cost > ALERT_LOOKUPS_PER_RUN) return mark(waiting, 'deferred (search limit)');
      // Set aside before waiting on anything, so that checks made side by side can't overspend.
      lookups += group.cost;

      const ids = await claimChecks(waiting.map((alert) => alert.id!));
      const claimed = confirmed.filter(({ alert }) => ids.includes(alert.id!));
      mark(waiting.filter((alert) => !ids.includes(alert.id!)), 'skipped (already checked)');
      if (!claimed.length) {
        lookups -= group.cost;
        return;
      }
      if (!(await search(group, claimed))) failed.push({ group, claimed });
    } catch (err) {
      console.error(`[alerts/check] ${routeOf(group)}:`, err);
      mark(group.alerts, 'error');
      problems.push(`Something went wrong while checking ${routeOf(group)}.`);
    }
  }

  /** Searches once and handles everyone who was waiting for it. False means no prices came back. */
  async function search(group: Group, claimed: Claimed): Promise<boolean> {
    // Counting checks that worked keeps a trip moving through its dates, whatever days it misses.
    const counts = group.alerts.map((alert) => alert.check_count);
    const alertDay = counts.some((count) => count === undefined) ? today : Math.max(...counts as number[]);
    let coverage: SearchCoverage | undefined;
    let found;
    try {
      found = await orchestrateSearch(toParams(group.alerts[0]), undefined, { alertDay, onCoverage: (c) => { coverage = c; } });
    } catch (err) {
      console.error(`[alerts/check] search for ${routeOf(group)}:`, err);
      return false;
    }
    if (coverage && coverage.planned > 0 && coverage.checked === 0) return false;

    const real = found.filter((result) => result.dataSource !== 'demo');
    const done: string[] = [];
    const unsent: string[] = [];
    for (const { alert, email } of claimed) {
      const id = alert.id!;
      const decision = decideAlert(alert, real);
      if (!decision) {
        status.set(id, real.length ? 'no trigger' : 'no results');
        done.push(id);
        continue;
      }
      try {
        await sendAlertEmail(alert, email, decision);
      } catch (err) {
        console.error(`[alerts/check] email for alert ${id}:`, err);
        status.set(id, 'error');
        unsent.push(id);
        continue;
      }
      status.set(id, 'alerted');
      done.push(id);
      // Without this the person could get the same email again tomorrow, which is better than
      // stopping here, before everyone else has theirs.
      await markAlerted(id, decision.result.price).catch((err) => console.error(`[alerts/check] alert ${id}:`, err));
    }
    if (unsent.length) problems.push(`${unsent.length} alert ${unsent.length === 1 ? 'email' : 'emails'} for ${routeOf(group)} could not be sent.`);

    const price = real.length ? Math.min(...real.map((result) => result.price)) : undefined;
    await recordChecked(done, { price, checkCount: alertDay + 1 });
    // The same dates are looked at again tomorrow, so the person still hears about this price.
    await recordChecked(unsent, { price });
    return true;
  }

  await eachOf(groups, checkGroup);

  // Providers often recover within minutes, so whatever failed gets one more try at the end. It may
  // go over the day's limit, because SerpApi doesn't charge for its own errors.
  await eachOf(failed.splice(0), async ({ group, claimed }) => {
    try {
      if (hasTime()) {
        lookups += group.cost;
        if (await search(group, claimed)) return;
      }
    } catch (err) {
      console.error(`[alerts/check] retry for ${routeOf(group)}:`, err);
    }
    mark(claimed.map(({ alert }) => alert), 'failed (no prices)');
    problems.push(`No prices came back for ${routeOf(group)}.`);
  });
  if (outOfTime) problems.push(`The run ran out of time with ${outOfTime} ${outOfTime === 1 ? 'alert' : 'alerts'} left. They go first tomorrow.`);

  return {
    checked: alerts.length,
    lookups,
    results: [...status].map(([id, text]) => ({ id, status: text })),
    problems,
  };
}

function toParams(alert: PriceAlert): SearchParams {
  return {
    origin: alert.origin,
    destination: alert.destination,
    flexibility: (alert.flexibility as SearchParams['flexibility']) ?? 'anytime',
    customDateStart: alert.custom_date_start ?? undefined,
    customDateEnd: alert.custom_date_end ?? undefined,
    tripDays: alert.trip_days ?? undefined,
  };
}

/** The alerts that are due, put together by trip. */
async function groupAlerts(
  alerts: PriceAlert[], today: number, mark: (alerts: PriceAlert[], status: string) => void
): Promise<Group[]> {
  const perPerson = new Map<string, number>();
  const groups = new Map<string, PriceAlert[]>();
  for (const alert of inCheckOrder(alerts, today)) {
    const owned = (perPerson.get(alert.user_id ?? '') ?? 0) + 1;
    perPerson.set(alert.user_id ?? '', owned);
    // New alerts are limited when they are saved. This covers ones resumed or added another way.
    if (owned > MAX_ALERTS_PER_PERSON) mark([alert], 'skipped (too many alerts)');
    else if (inCooldown(alert)) mark([alert], 'skipped (cooldown)');
    else if (datesHavePassed(alert)) mark([alert], 'skipped (dates passed)');
    else {
      const key = tripKey(alert);
      groups.set(key, [...groups.get(key) ?? [], alert]);
    }
  }
  return Promise.all([...groups.values()].map(async (members) => ({
    alerts: members,
    cost: alertCheckCost((await resolveDestination(members[0].destination)).length),
  })));
}
