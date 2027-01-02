import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { getSupabaseAdmin } from './client';
import { AirportPairSummary, RouteFare, summarizeCityRoutes } from '../routes/summarize';
import { CityRoute, routeForAirports } from '../routes/cities';

/** A fare found by a search. `seenAt` is when the provider looked it up, not when we reused it. */
export interface FoundFare {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  price: number;
  airline: string;
  stops: number;
  seenAt?: string;
}

const SAVE_TIMEOUT_MS = 3000;
const PAGE_SIZE = 1000; // Supabase returns at most 1,000 rows per request

function isConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** True until migration 0003_route_fares.sql has been run. The pages then behave as if empty. */
function isMissingTable(error: { code?: string }): boolean {
  return error.code === 'PGRST205' || error.code === '42P01';
}

function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000);
}

/**
 * A cached copy is only reused within the clock hour it was loaded in. Next.js serves an
 * expired copy once before refreshing it, which on a quiet page could be weeks old.
 */
function currentHour(): number {
  return Math.floor(Date.now() / 3_600_000);
}

/**
 * Saves fares that a search has already paid for. Makes no provider calls and never throws.
 * When several share the same dates, the cheapest is kept. Callers pass only round-trip economy fares from Google Flights, so that every price on a
 * route page means the same thing.
 */
export async function saveRouteFares(fares: FoundFare[], tripDays: number): Promise<void> {
  if (!isConfigured()) return;

  const rows = new Map<string, { price: number } & Record<string, unknown>>();
  for (const fare of fares) {
    const seen = Date.parse(fare.seenAt ?? '');
    if (Number.isNaN(seen) || !fare.airline || !(fare.price > 0)) continue;
    // A different length means the reported dates aren't the ones that were priced.
    if (!fare.returnDate || daysBetween(fare.departureDate, fare.returnDate) !== tripDays) continue;
    if (!routeForAirports(fare.origin, fare.destination)) continue;
    // Postgres rejects a batch that contains the same key twice.
    const key = [fare.origin, fare.destination, fare.departureDate, fare.returnDate].join();
    const kept = rows.get(key);
    if (kept && kept.price <= fare.price) continue;
    rows.set(key, {
      origin: fare.origin,
      destination: fare.destination,
      departure_date: fare.departureDate,
      return_date: fare.returnDate,
      price: fare.price,
      airline: fare.airline,
      stops: fare.stops,
      observed_at: new Date(seen).toISOString(),
    });
  }
  if (!rows.size) return;

  try {
    const { error } = await getSupabaseAdmin()
      .from('route_fares')
      .upsert([...rows.values()], { onConflict: 'origin,destination,departure_date,return_date' })
      // A search waits for this near its own time limit, so a slow database must not hold it up.
      .abortSignal(AbortSignal.timeout(SAVE_TIMEOUT_MS));
    if (error) console.error('[route-fares] save failed:', error.message);
  } catch (err) {
    console.error('[route-fares] save failed:', err);
  }
}

const loadRouteFares = unstable_cache(async (from: string[], to: string[], _hour: number): Promise<RouteFare[]> => {
  if (!isConfigured()) return [];
  const { data, error } = await getSupabaseAdmin()
    .from('current_route_fares')
    .select('*')
    .in('origin', from)
    .in('destination', to)
    .order('price')
    .limit(PAGE_SIZE);
  if (error) {
    if (isMissingTable(error)) return [];
    // An error tells search engines to come back later. An empty page would tell them to drop it.
    throw new Error(`Could not load route fares: ${error.message}`);
  }
  return data.map((row) => ({
    origin: row.origin,
    destination: row.destination,
    departureDate: row.departure_date,
    returnDate: row.return_date,
    price: Number(row.price),
    airline: row.airline,
    stops: row.stops,
    observedAt: row.observed_at,
  }));
}, ['route-fares'], { revalidate: 3600 });

/** Current saved fares for one city route, cheapest first. Shared within a single page render. */
export const getRouteFares = cache((route: CityRoute) =>
  loadRouteFares(route.from.airports, route.to.airports, currentHour())
);

/** Current saved fares from one airport to several, cheapest first. */
export function getSavedFares(origin: string, destinations: string[]): Promise<RouteFare[]> {
  return loadRouteFares([origin], destinations, currentHour());
}

const loadPairSummaries = unstable_cache(
  async (_hour: number): Promise<AirportPairSummary[]> => {
    if (!isConfigured()) return [];
    const pairs: AirportPairSummary[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await getSupabaseAdmin()
        .from('route_fare_summary')
        .select('*')
        .order('origin')
        .order('destination')
        .range(from, from + PAGE_SIZE - 1);
      if (error) {
        if (isMissingTable(error)) return [];
        throw new Error(`Could not load routes: ${error.message}`);
      }
      for (const row of data) {
        pairs.push({
          origin: row.origin,
          destination: row.destination,
          fares: row.fares,
          minPrice: Number(row.min_price),
          lastSeen: row.last_seen,
        });
      }
      if (data.length < PAGE_SIZE) return pairs;
    }
  },
  ['route-fare-summary'],
  { revalidate: 3600 }
);

/** Every city route with enough current fares to list. Reloaded every hour. */
export async function getCityRoutes() {
  return summarizeCityRoutes(await loadPairSummaries(currentHour()));
}
