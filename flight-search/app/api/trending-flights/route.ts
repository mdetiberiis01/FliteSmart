import { NextRequest, NextResponse } from 'next/server';
import { findAviasalesFares } from '@/lib/aviasales/flight-search';
import { isMockMode } from '@/lib/search/orchestrator';
import { getSavedFares } from '@/lib/supabase/route-fares';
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

type Fare = Pick<TrendingFlight, 'price' | 'segments' | 'aviasalesTicket' | 'departureDate' | 'returnDate'>;

function toCard(origin: string, dest: (typeof POPULAR_DESTINATIONS)[number], fare: Fare): TrendingFlight {
  return {
    city: dest.city,
    country: dest.country,
    origin,
    destination: dest.city,
    destinationCode: dest.iata,
    price: fare.price,
    tag: dest.tag,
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

const SAVED_FARE_DAYS = 7;

/** One-week trips that earlier searches found in the last few days, cheapest first. */
async function findSavedFares(origin: string, earliest: string): Promise<Map<string, Fare>> {
  const seenSince = Date.now() - SAVED_FARE_DAYS * 86_400_000;
  const cheapest = new Map<string, Fare>();
  try {
    for (const fare of await getSavedFares(origin, POPULAR_DESTINATIONS.map((dest) => dest.iata))) {
      if (cheapest.has(fare.destination) || fare.departureDate < earliest || Date.parse(fare.observedAt) < seenSince) continue;
      if (fare.returnDate === addDays(new Date(fare.departureDate), 7)) cheapest.set(fare.destination, fare);
    }
  } catch (err) {
    console.error('[trending] no saved fares:', (err as Error).message);
  }
  return cheapest;
}

/**
 * Fares for the homepage. Nothing here may cost money, because this runs on every visit: prices
 * come from Aviasales, which is free, or from searches that were already paid for. Cities keep
 * their usual order, and ones without a price are left out.
 */
async function findFreeFares(origin: string): Promise<TrendingFlight[]> {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.destinations;

  const earliest = addDays(new Date(), 3);
  const saved = findSavedFares(origin, earliest);
  const fares = await Promise.all(
    POPULAR_DESTINATIONS.filter((dest) => dest.iata !== origin).map(async (dest) => {
      const target = addDays(new Date(), (DEST_WEEKS_OUT[dest.iata] ?? 6) * 7).slice(0, 7);
      for (const month of withNextMonth(target)) {
        const best = (await findAviasalesFares(origin, dest.iata, month, 7))
          .filter((f) => f.departureDate >= earliest)
          .sort((a, b) => a.price - b.price)[0];
        if (best) return toCard(origin, dest, best);
      }
      const known = (await saved).get(dest.iata);
      return known ? toCard(origin, dest, known) : null;
    })
  );
  const destinations = fares.filter((fare) => fare !== null);
  if (destinations.length >= MIN_CARDS) cache.set(origin, { ts: Date.now(), destinations });
  return destinations;
}

async function respondWithGuess(request: NextRequest) {
  let origin = guessOrigin(request.headers);
  let destinations = await findFreeFares(origin);
  if (destinations.length < MIN_CARDS && origin !== DEFAULT_ORIGIN) {
    origin = DEFAULT_ORIGIN;
    destinations = await findFreeFares(origin);
  }
  return NextResponse.json({ originName: getAirportInfo(origin).city, destinations: destinations.slice(0, 6) });
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.searchParams.get('origin')?.toUpperCase();
  if (isMockMode()) {
    return NextResponse.json({ originName: getAirportInfo(origin ?? DEFAULT_ORIGIN).city, destinations: buildMockTrending() });
  }

  if (!origin) return respondWithGuess(request);
  if (!/^[A-Z]{3}$/.test(origin)) return NextResponse.json({ destinations: [] });

  const destinations = [...await findFreeFares(origin)].sort((a, b) => a.price - b.price).slice(0, 6);
  return NextResponse.json({ destinations });
}
