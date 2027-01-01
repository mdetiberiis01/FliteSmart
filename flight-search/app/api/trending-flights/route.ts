import { NextRequest, NextResponse } from 'next/server';
import { findAviasalesFares } from '@/lib/aviasales/flight-search';
import { searchFlights, type FlightResult } from '@/lib/serpapi/flight-search';
import { isMockMode } from '@/lib/search/orchestrator';
import { FoundFare, saveRouteFares } from '@/lib/supabase/route-fares';
import { limitsFor } from '@/lib/search/lookup-limits';
import { TRENDING_REUSE_SECONDS } from '@/lib/search/search-budget';
import { DEFAULT_ORIGIN, guessOrigin } from '@/lib/geo/guess-origin';
import { getAirportInfo } from '@/lib/geo/airport-lookup';
import type { PhotoCity } from '@/lib/city-photos';
import type { FlightSegment } from '@/types/search';

export interface TrendingFlight {
  city: string;
  country: string;
  origin?: string; // airport the fare leaves from
  destination: string;
  destinationCode?: string; // airport the fare is for
  price: number;
  tag?: string;
  bookingUrl?: string;
  segments?: FlightSegment[];
  aviasalesTicket?: string;
  departureDate?: string;
  returnDate?: string;
}

const POPULAR_DESTINATIONS: { iata: string; city: PhotoCity; country: string; tag?: string }[] = [
  { iata: 'NRT', city: 'Tokyo',        country: 'Japan', tag: 'Popular' },
  { iata: 'DPS', city: 'Bali',         country: 'Indonesia', tag: 'Trending' },
  { iata: 'CDG', city: 'Paris',        country: 'France' },
  { iata: 'BCN', city: 'Barcelona',    country: 'Spain', tag: 'Hot deal' },
  { iata: 'LHR', city: 'London',       country: 'UK' },
  { iata: 'DXB', city: 'Dubai',        country: 'UAE' },
  { iata: 'ICN', city: 'Seoul',        country: 'South Korea' },
  { iata: 'SIN', city: 'Singapore',    country: 'Singapore' },
  { iata: 'HKT', city: 'Phuket',       country: 'Thailand' },
  { iata: 'SYD', city: 'Sydney',       country: 'Australia' },
];

// How many weeks out each destination is priced, varied so the cards show different dates.
// One date each keeps a homepage visit from a new airport to 10 paid searches.
const DEST_WEEKS_OUT: Record<string, number> = {
  NRT: 5, DPS: 6, CDG: 4, BCN: 7, LHR: 8, DXB: 6, ICN: 10, SIN: 7, HKT: 9, SYD: 8,
};

function addDays(date: Date, days: number): string {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

// Mock data with varied realistic dates per destination (staggered across next 12 weeks)
function buildMockTrending(): TrendingFlight[] {
  const base = new Date();
  const MOCK_BASE = [
    { city: 'Tokyo',      country: 'Japan',      destination: 'Tokyo',      price: 689, tag: 'Popular',   weeksOut: 5,  tripDays: 10 },
    { city: 'Bali',       country: 'Indonesia',  destination: 'Bali',       price: 520, tag: 'Trending',  weeksOut: 8,  tripDays: 7  },
    { city: 'Paris',      country: 'France',     destination: 'Paris',      price: 430, tag: undefined,   weeksOut: 4,  tripDays: 6  },
    { city: 'Barcelona',  country: 'Spain',      destination: 'Barcelona',  price: 415, tag: 'Hot deal',  weeksOut: 6,  tripDays: 5  },
    { city: 'London',     country: 'UK',         destination: 'London',     price: 380, tag: undefined,   weeksOut: 3,  tripDays: 7  },
    { city: 'Dubai',      country: 'UAE',        destination: 'Dubai',      price: 560, tag: undefined,   weeksOut: 10, tripDays: 8  },
  ];
  return MOCK_BASE.map(({ weeksOut, tripDays, ...rest }) => {
    const dep = addDays(base, weeksOut * 7);
    const ret = addDays(new Date(dep), tripDays);
    return { ...rest, departureDate: dep, returnDate: ret };
  });
}

function toCard(origin: string, dest: (typeof POPULAR_DESTINATIONS)[number], fare: FlightResult): TrendingFlight {
  return {
    city: dest.city,
    country: dest.country,
    origin,
    destination: dest.city,
    destinationCode: dest.iata,
    price: fare.price,
    tag: dest.tag,
    bookingUrl: fare.bookingUrl,
    segments: fare.segments,
    aviasalesTicket: fare.aviasalesTicket,
    departureDate: fare.departureDate,
    returnDate: fare.returnDate,
  };
}

// In-process cache: keyed by origin IATA, expires after 1 hour
const cache = new Map<string, { ts: number; destinations: TrendingFlight[] }>();
const CACHE_TTL = 60 * 60 * 1000;

const MIN_CARDS = 3; // the homepage shows plain cards when there are fewer fares than this

/** A month (YYYY-MM) and the one after it. */
function withNextMonth(month: string): string[] {
  const [year, m] = month.split('-').map(Number);
  return [month, new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 7)];
}

/**
 * Fares for a visitor who hasn't said where they fly from. Uses Aviasales only, which is
 * free, because this runs on every first visit. Cities keep their usual order.
 */
async function findFreeFares(origin: string): Promise<TrendingFlight[]> {
  const key = `free:${origin}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.destinations;

  const earliest = addDays(new Date(), 3);
  const fares = await Promise.all(
    POPULAR_DESTINATIONS.filter((dest) => dest.iata !== origin).map(async (dest) => {
      const target = addDays(new Date(), (DEST_WEEKS_OUT[dest.iata] ?? 6) * 7).slice(0, 7);
      for (const month of withNextMonth(target)) {
        const best = (await findAviasalesFares(origin, dest.iata, month, 7))
          .filter((f) => f.departureDate >= earliest)
          .sort((a, b) => a.price - b.price)[0];
        if (best) return toCard(origin, dest, best);
      }
      return null;
    })
  );
  const destinations = fares.filter((fare) => fare !== null).slice(0, 6);
  if (destinations.length >= MIN_CARDS) cache.set(key, { ts: Date.now(), destinations });
  return destinations;
}

async function respondWithGuess(request: NextRequest) {
  let origin = guessOrigin(request.headers);
  let destinations = await findFreeFares(origin);
  if (destinations.length < MIN_CARDS && origin !== DEFAULT_ORIGIN) {
    origin = DEFAULT_ORIGIN;
    destinations = await findFreeFares(origin);
  }
  return NextResponse.json({ originName: getAirportInfo(origin).city, destinations });
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.searchParams.get('origin')?.toUpperCase();
  if (isMockMode()) {
    return NextResponse.json({ originName: getAirportInfo(origin ?? DEFAULT_ORIGIN).city, destinations: buildMockTrending() });
  }

  if (!origin) return respondWithGuess(request);
  if (!/^[A-Z]{3}$/.test(origin)) return NextResponse.json({ destinations: [] });

  const hit = cache.get(origin);
  if (hit && Date.now() - hit.ts < CACHE_TTL) {
    return NextResponse.json({ destinations: hit.destinations });
  }

  // Dates are counted from the start of a fixed 3-day block, not from today, so that
  // the same lookups are reused for the whole block instead of being paid for daily.
  const blockMs = TRENDING_REUSE_SECONDS * 1000;
  const blockStart = new Date(Math.floor(Date.now() / blockMs) * blockMs);

  const found: FoundFare[] = [];
  const limits = await limitsFor(request, 'homepage');
  const settled = await limits.run(() => Promise.allSettled(
    POPULAR_DESTINATIONS.map(async (dest) => {
      const dep = addDays(blockStart, (DEST_WEEKS_OUT[dest.iata] ?? 6) * 7);
      const ret = addDays(new Date(dep), 7);
      // Aviasales is free, so a paid lookup is only made when it has no fare that month.
      const earliest = addDays(new Date(), 3);
      let flights = (await findAviasalesFares(origin, dest.iata, dep.slice(0, 7), 7))
        .filter((f) => f.departureDate >= earliest);
      const fromGoogle = flights.length === 0;
      if (fromGoogle) {
        ({ flights } = await searchFlights(origin, dest.iata, dep, ret, 'economy', TRENDING_REUSE_SECONDS));
      }
      const best = flights.filter((f) => f.price > 0).sort((a, b) => a.price - b.price)[0];

      if (!best) return null;
      if (fromGoogle) found.push({ ...best, origin, destination: dest.iata });
      return toCard(origin, dest, best);
    })
  ));

  await saveRouteFares(found, 7);

  const destinations = settled
    .filter((r): r is PromiseFulfilledResult<TrendingFlight> => r.status === 'fulfilled' && r.value !== null)
    .map((r) => r.value)
    .sort((a, b) => a.price - b.price)
    .slice(0, 6);

  // No live fares: say so rather than show sample prices as if they were real.
  if (destinations.length === 0) return NextResponse.json({ destinations: [] }, { headers: limits.headers });

  // With a limit reached, some fares are missing for this visitor only.
  if (!limits.reached()) cache.set(origin, { ts: Date.now(), destinations });
  return NextResponse.json({ destinations }, { headers: limits.headers });
}
