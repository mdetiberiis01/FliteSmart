import { NextRequest, NextResponse } from 'next/server';
import { findAviasalesFares } from '@/lib/aviasales/flight-search';
import { searchFlights } from '@/lib/serpapi/flight-search';
import { isMockMode } from '@/lib/search/orchestrator';
import { FoundFare, saveRouteFares } from '@/lib/supabase/route-fares';
import { TRENDING_REUSE_SECONDS } from '@/lib/search/search-budget';
import type { FlightSegment } from '@/types/search';

export interface TrendingFlight {
  city: string;
  country: string;
  destination: string;
  destinationCode?: string; // airport the fare is for
  price: number;
  photo: string;
  tag?: string;
  bookingUrl?: string;
  segments?: FlightSegment[];
  aviasalesTicket?: string;
  departureDate?: string;
  returnDate?: string;
}

const POPULAR_DESTINATIONS = [
  { iata: 'NRT', city: 'Tokyo',        country: 'Japan',        photo: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=600&q=80', tag: 'Popular' },
  { iata: 'DPS', city: 'Bali',         country: 'Indonesia',    photo: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=600&q=80', tag: 'Trending' },
  { iata: 'CDG', city: 'Paris',        country: 'France',       photo: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=600&q=80' },
  { iata: 'BCN', city: 'Barcelona',    country: 'Spain',        photo: 'https://images.unsplash.com/photo-1539037116277-4db20889f2d4?w=600&q=80', tag: 'Hot deal' },
  { iata: 'LHR', city: 'London',       country: 'UK',           photo: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=600&q=80' },
  { iata: 'DXB', city: 'Dubai',        country: 'UAE',          photo: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=600&q=80' },
  { iata: 'ICN', city: 'Seoul',        country: 'South Korea',  photo: 'https://images.unsplash.com/photo-1617369120004-4848bbc79a68?w=600&q=80' },
  { iata: 'SIN', city: 'Singapore',    country: 'Singapore',    photo: 'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=600&q=80' },
  { iata: 'HKT', city: 'Phuket',       country: 'Thailand',     photo: 'https://images.unsplash.com/photo-1589394815804-964ed0be2eb5?w=600&q=80' },
  { iata: 'SYD', city: 'Sydney',       country: 'Australia',    photo: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=600&q=80' },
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
    { city: 'Tokyo',      country: 'Japan',      destination: 'Tokyo',      price: 689, photo: POPULAR_DESTINATIONS[0].photo, tag: 'Popular',   weeksOut: 5,  tripDays: 10 },
    { city: 'Bali',       country: 'Indonesia',  destination: 'Bali',       price: 520, photo: POPULAR_DESTINATIONS[1].photo, tag: 'Trending',  weeksOut: 8,  tripDays: 7  },
    { city: 'Paris',      country: 'France',     destination: 'Paris',      price: 430, photo: POPULAR_DESTINATIONS[2].photo, tag: undefined,   weeksOut: 4,  tripDays: 6  },
    { city: 'Barcelona',  country: 'Spain',      destination: 'Barcelona',  price: 415, photo: POPULAR_DESTINATIONS[3].photo, tag: 'Hot deal',  weeksOut: 6,  tripDays: 5  },
    { city: 'London',     country: 'UK',         destination: 'London',     price: 380, photo: POPULAR_DESTINATIONS[4].photo, tag: undefined,   weeksOut: 3,  tripDays: 7  },
    { city: 'Dubai',      country: 'UAE',        destination: 'Dubai',      price: 560, photo: POPULAR_DESTINATIONS[5].photo, tag: undefined,   weeksOut: 10, tripDays: 8  },
  ];
  return MOCK_BASE.map(({ weeksOut, tripDays, ...rest }) => {
    const dep = addDays(base, weeksOut * 7);
    const ret = addDays(new Date(dep), tripDays);
    return { ...rest, departureDate: dep, returnDate: ret };
  });
}

// In-process cache: keyed by origin IATA, expires after 1 hour
const cache = new Map<string, { ts: number; destinations: TrendingFlight[] }>();
const CACHE_TTL = 60 * 60 * 1000;

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.searchParams.get('origin')?.toUpperCase();
  if (!origin) return NextResponse.json({ destinations: [] });

  if (isMockMode()) {
    return NextResponse.json({ destinations: buildMockTrending() });
  }

  const hit = cache.get(origin);
  if (hit && Date.now() - hit.ts < CACHE_TTL) {
    return NextResponse.json({ destinations: hit.destinations });
  }

  // Dates are counted from the start of a fixed 3-day block, not from today, so that
  // the same lookups are reused for the whole block instead of being paid for daily.
  const blockMs = TRENDING_REUSE_SECONDS * 1000;
  const blockStart = new Date(Math.floor(Date.now() / blockMs) * blockMs);

  const found: FoundFare[] = [];
  const settled = await Promise.allSettled(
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
      return {
        city: dest.city,
        country: dest.country,
        destination: dest.city,
        destinationCode: dest.iata,
        price: best.price,
        photo: dest.photo,
        tag: dest.tag,
        bookingUrl: best.bookingUrl,
        segments: best.segments,
        aviasalesTicket: best.aviasalesTicket,
        departureDate: best.departureDate,
        returnDate: best.returnDate,
      } as TrendingFlight;
    })
  );

  await saveRouteFares(found, 7);

  const destinations = settled
    .filter((r): r is PromiseFulfilledResult<TrendingFlight> => r.status === 'fulfilled' && r.value !== null)
    .map((r) => r.value)
    .sort((a, b) => a.price - b.price)
    .slice(0, 6);

  // No live fares: say so rather than show sample prices as if they were real.
  if (destinations.length === 0) return NextResponse.json({ destinations: [] });

  cache.set(origin, { ts: Date.now(), destinations });
  return NextResponse.json({ destinations });
}
