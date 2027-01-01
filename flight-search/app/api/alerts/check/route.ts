import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { datesHavePassed, decideAlert } from '@/lib/alerts/rules';
import { resolveDestination } from '@/lib/geo/resolve-destination';
import { sendAlertEmail } from '@/lib/resend/send-alert-email';
import { orchestrateSearch } from '@/lib/search/orchestrator';
import { ALERT_LOOKUPS_PER_RUN, alertCheckCost, dayNumber } from '@/lib/search/search-budget';
import {
  claimCheck, getActiveAlerts, markAlerted, recordSeenPrice, type PriceAlert,
} from '@/lib/supabase/alerts';
import type { SearchParams, SearchResult } from '@/types/search';

export const maxDuration = 60;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function shouldAlert(lastAlertedAt: string | null | undefined): boolean {
  if (!lastAlertedAt) return true;
  return Date.now() - new Date(lastAlertedAt).getTime() > ONE_DAY_MS;
}

function isAuthorized(req: NextRequest): boolean {
  // Each run spends paid searches and sends email, so a deployed build must have a secret.
  if (!process.env.CRON_SECRET) return process.env.NODE_ENV !== 'production';
  const bearer = req.headers.get('authorization');
  const legacy = req.headers.get('x-cron-secret');
  return bearer === `Bearer ${process.env.CRON_SECRET}` || legacy === process.env.CRON_SECRET;
}

/** Longest-waiting first. Without check times, the starting point moves daily so every alert gets a turn. */
function inCheckOrder(alerts: PriceAlert[], today: number): PriceAlert[] {
  const offset = alerts.length ? today % alerts.length : 0;
  return [...alerts.slice(offset), ...alerts.slice(0, offset)].sort((a, b) =>
    (a.last_checked_at ?? '').localeCompare(b.last_checked_at ?? ''));
}

async function runChecks() {
  const alerts = await getActiveAlerts();
  const results: { id: string; status: string }[] = [];
  const today = dayNumber();
  const searches = new Map<string, Promise<SearchResult[]>>();
  let lookups = 0;

  for (const alert of inCheckOrder(alerts, today)) {
    const id = alert.id!;
    if (!shouldAlert(alert.last_alerted_at)) {
      results.push({ id, status: 'skipped (cooldown)' });
      continue;
    }
    if (datesHavePassed(alert)) {
      results.push({ id, status: 'skipped (dates passed)' });
      continue;
    }

    try {
      const params: SearchParams = {
        origin: alert.origin,
        destination: alert.destination,
        flexibility: (alert.flexibility as SearchParams['flexibility']) ?? 'anytime',
        customDateStart: alert.custom_date_start ?? undefined,
        customDateEnd: alert.custom_date_end ?? undefined,
        tripDays: alert.trip_days ?? undefined,
      };
      // Counting an alert's own checks keeps it moving through its dates even when it misses a day.
      const alertDay = alert.check_count ?? today;
      const key = JSON.stringify([params, alertDay]);

      const cost = searches.has(key) ? 0 : alertCheckCost((await resolveDestination(alert.destination)).length);
      if (lookups + cost > ALERT_LOOKUPS_PER_RUN) {
        results.push({ id, status: 'deferred (search limit)' });
        continue;
      }
      if (!(await claimCheck(alert))) {
        results.push({ id, status: 'skipped (already checked)' });
        continue;
      }
      if (!searches.has(key)) {
        lookups += cost;
        searches.set(key, orchestrateSearch(params, undefined, { alertDay }));
      }

      const found = (await searches.get(key)!).filter((r) => r.dataSource !== 'demo');
      if (found.length === 0) {
        results.push({ id, status: 'no results' });
        continue;
      }
      await recordSeenPrice(id, Math.min(...found.map((r) => r.price)));

      const decision = decideAlert(alert, found);
      if (!decision) {
        results.push({ id, status: 'no trigger' });
        continue;
      }
      await sendAlertEmail(alert, decision);
      await markAlerted(id, decision.result.price);
      results.push({ id, status: 'alerted' });
    } catch (err) {
      console.error(`[alerts/check] error for alert ${id}:`, err);
      results.push({ id, status: 'error' });
    }
  }

  // On a quiet day nobody would trigger the homepage's own refresh, and it could show departed trips.
  revalidatePath('/');

  return { checked: alerts.length, lookups, results };
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const data = await runChecks();
    return NextResponse.json(data);
  } catch (err) {
    console.error('[alerts/check] GET error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const data = await runChecks();
    return NextResponse.json(data);
  } catch (err) {
    console.error('[alerts/check] POST error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
