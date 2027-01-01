import { NextRequest, NextResponse } from 'next/server';
import { findAviasalesFares } from '@/lib/aviasales/flight-search';
import { pickDeal } from '@/lib/deals/pick-deal';
import { getAirportInfo } from '@/lib/geo/airport-lookup';
import { DEFAULT_ORIGIN, guessOrigin } from '@/lib/geo/guess-origin';
import { getCityRoutes, getRouteFares } from '@/lib/supabase/route-fares';
import type { Deal } from '@/types/deals';

/**
 * Fares well below what other dates cost on the same route, for the homepage. It runs on every
 * visit, so it only uses what is free: Aviasales fares, and Google fares that searches already found.
 */

// Cities the destination photos above the deals don't already show.
const DESTINATIONS = ['LIS', 'FCO', 'AMS', 'MAD', 'DUB', 'KEF', 'CUN', 'SJU', 'MIA', 'LAX', 'LAS', 'BKK'];
const SHOWN_IN_PHOTOS = new Set(['Tokyo', 'Bali', 'Paris', 'Barcelona', 'London', 'Dubai', 'Seoul', 'Singapore', 'Phuket', 'Sydney']);
const TRIP_DAYS = { min: 5, max: 10 };
const MONTHS = 3;
const SAVED_ROUTES = 12;
const SAVED_MAX_AGE_DAYS = 7;
const SHOWN = 4;
const MIN_SHOWN = 3;
const CACHE_TTL = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const cache = new Map<string, { ts: number; deals: Deal[] }>();

const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

async function findAviasalesDeals(origin: string, earliest: string): Promise<Deal[]> {
  const [year, month] = earliest.split('-').map(Number);
  const months = Array.from({ length: MONTHS }, (_, i) => new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7));
  const home = getAirportInfo(origin).city;

  const found = await Promise.all(
    DESTINATIONS.filter((code) => getAirportInfo(code).city !== home).map(async (code): Promise<Deal | null> => {
      const fares = (await Promise.all(months.map((m) => findAviasalesFares(origin, code, m, TRIP_DAYS)))).flat();
      const deal = pickDeal(fares.filter((fare) => fare.departureDate >= earliest));
      if (!deal) return null;
      const { fare, ...comparison } = deal;
      return {
        ...comparison,
        origin,
        destination: code,
        city: getAirportInfo(code).city,
        departureDate: fare.departureDate,
        returnDate: fare.returnDate,
        price: fare.price,
        airline: fare.airline,
        stops: fare.stops,
        aviasalesTicket: fare.aviasalesTicket,
        foundOn: fare.foundOn!,
      };
    })
  );
  return found.filter((deal) => deal !== null);
}

/** Aviasales has few dates on many routes. Fares saved from Google Flights fill the gaps. */
async function findSavedDeals(origin: string, earliest: string): Promise<Deal[]> {
  try {
    const routes = (await getCityRoutes())
      .filter(({ route }) => route.from.airports.includes(origin) && !SHOWN_IN_PHOTOS.has(route.to.name))
      .slice(0, SAVED_ROUTES);
    const oldest = daysFromNow(-SAVED_MAX_AGE_DAYS);
    const found = await Promise.all(routes.map(async ({ route }): Promise<Deal | null> => {
      const fares = (await getRouteFares(route)).filter((fare) => fare.departureDate >= earliest && fare.observedAt >= oldest);
      // Fares come cheapest first, and one date can have several. Only its lowest counts.
      const byDate = [...new Map([...fares].reverse().map((fare) => [fare.departureDate, fare])).values()];
      const deal = pickDeal(byDate);
      if (!deal) return null;
      const { fare, ...comparison } = deal;
      return {
        ...comparison,
        origin: fare.origin,
        destination: fare.destination,
        city: route.to.name,
        departureDate: fare.departureDate,
        returnDate: fare.returnDate,
        price: fare.price,
        airline: fare.airline,
        stops: fare.stops,
        foundOn: fare.observedAt,
      };
    }));
    return found.filter((deal) => deal !== null);
  } catch (err) {
    console.error('[deals] saved fares:', (err as Error).message);
    return [];
  }
}

async function findDeals(origin: string): Promise<Deal[]> {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.deals;

  const earliest = daysFromNow(5);
  const [aviasales, saved] = await Promise.all([findAviasalesDeals(origin, earliest), findSavedDeals(origin, earliest)]);
  const cities = new Set(aviasales.map((deal) => deal.city));
  const deals = [...aviasales, ...saved.filter((deal) => !cities.has(deal.city))]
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
