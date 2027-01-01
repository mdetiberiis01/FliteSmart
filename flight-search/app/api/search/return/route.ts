import { NextRequest, NextResponse } from 'next/server';
import { limitsFor } from '@/lib/search/lookup-limits';
import { findReturnFlight } from '@/lib/serpapi/flight-search';

export const maxDuration = 60;

const AIRPORT = /^[A-Z]{3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOKEN = /^[\w+/=-]{1,4000}$/;
const CABINS = ['economy', 'premium_economy', 'business', 'first'];

/** Finds the real return flight for one search result. Costs one paid search, so it runs only on request. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { origin, destination, departureDate, returnDate, departureToken, cabinClass = 'economy' } = body ?? {};

  const matches = (pattern: RegExp, value: unknown) => typeof value === 'string' && pattern.test(value);
  if (
    !matches(AIRPORT, origin) || !matches(AIRPORT, destination) ||
    !matches(DATE, departureDate) || !matches(DATE, returnDate) ||
    !matches(TOKEN, departureToken) || !CABINS.includes(cabinClass)
  ) {
    return NextResponse.json({ error: 'Invalid flight' }, { status: 400 });
  }

  const limits = await limitsFor(req, 'search');
  try {
    const found = await limits.run(() => findReturnFlight({ origin, destination, departureDate, returnDate, departureToken, cabinClass }));
    if (!found) return NextResponse.json({ error: 'No return flights found' }, { status: 404, headers: limits.headers });
    return NextResponse.json(found, { headers: limits.headers });
  } catch (err) {
    const limit = limits.reached();
    if (limit) return NextResponse.json({ error: 'Search limit reached', limit }, { status: 429, headers: limits.headers });
    console.error('[search/return]', err);
    return NextResponse.json({ error: 'Return flights are unavailable right now' }, { status: 503, headers: limits.headers });
  }
}
