import { NextRequest, NextResponse } from 'next/server';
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

  try {
    const found = await findReturnFlight({ origin, destination, departureDate, returnDate, departureToken, cabinClass });
    if (!found) return NextResponse.json({ error: 'No return flights found' }, { status: 404 });
    return NextResponse.json(found);
  } catch (err) {
    console.error('[search/return]', err);
    return NextResponse.json({ error: 'Return flights are unavailable right now' }, { status: 503 });
  }
}
