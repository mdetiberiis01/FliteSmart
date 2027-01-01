import { NextRequest, NextResponse } from 'next/server';
import { findAviasalesFares } from '@/lib/aviasales/flight-search';
import { pickDeal } from '@/lib/deals/pick-deal';
import { getAirportInfo } from '@/lib/geo/airport-lookup';
import { DEFAULT_ORIGIN, guessOrigin } from '@/lib/geo/guess-origin';
import type { Deal } from '@/types/deals';

/**
 * Fares well below what nearby dates cost, for the homepage. Uses Aviasales only, which is free,
 * because this runs on every visit. Its prices are never older than yesterday.
 */

// Cities the destination photos above don't already show.
const DESTINATIONS = ['LIS', 'FCO', 'AMS', 'MAD', 'DUB', 'KEF', 'CUN', 'SJU', 'MIA', 'LAX', 'LAS', 'BKK'];
const TRIP_DAYS = 7;
const SHOWN = 4;
const MIN_SHOWN = 3;
const CACHE_TTL = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const cache = new Map<string, { ts: number; deals: Deal[] }>();

const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

async function findDeals(origin: string): Promise<Deal[]> {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.deals;

  const earliest = daysFromNow(5);
  const [year, month] = earliest.split('-').map(Number);
  const months = [earliest.slice(0, 7), new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7)];
  const home = getAirportInfo(origin).city;

  const found = await Promise.all(
    DESTINATIONS.filter((code) => getAirportInfo(code).city !== home).map(async (code): Promise<Deal | null> => {
      const fares = (await Promise.all(months.map((m) => findAviasalesFares(origin, code, m, TRIP_DAYS)))).flat();
      const deal = pickDeal(fares.filter((fare) => fare.departureDate >= earliest));
      if (!deal) return null;
      const { fare, typicalPrice, percentBelow } = deal;
      const { city, country } = getAirportInfo(code);
      return {
        origin,
        destination: code,
        city,
        country,
        departureDate: fare.departureDate,
        returnDate: fare.returnDate,
        price: fare.price,
        airline: fare.airline,
        stops: fare.stops,
        aviasalesTicket: fare.aviasalesTicket,
        foundOn: fare.foundOn!,
        typicalPrice,
        percentBelow,
      };
    })
  );

  const deals = found
    .filter((deal) => deal !== null)
    .sort((a, b) => b.percentBelow - a.percentBelow)
    .slice(0, SHOWN);
  if (deals.length >= MIN_SHOWN) cache.set(origin, { ts: Date.now(), deals });
  return deals;
}

export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams.get('origin')?.toUpperCase();
  if (asked !== undefined && (!/^[A-Z]{3}$/.test(asked) || !getAirportInfo(asked).country)) {
    return NextResponse.json({ deals: [] });
  }

  let origin = asked ?? guessOrigin(request.headers);
  let deals = await findDeals(origin);
  if (!asked && deals.length < MIN_SHOWN && origin !== DEFAULT_ORIGIN) {
    origin = DEFAULT_ORIGIN;
    deals = await findDeals(origin);
  }
  return NextResponse.json({ originName: getAirportInfo(origin).city, deals: deals.length >= MIN_SHOWN ? deals : [] });
}
