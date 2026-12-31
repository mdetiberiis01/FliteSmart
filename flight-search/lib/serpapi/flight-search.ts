import { SerpApiFlightsResponse } from '@/types/serpapi';
import { PricePoint } from '@/types/search';
import { SEARCH_REUSE_SECONDS } from '../search/search-budget';

const SERPAPI_KEY = process.env.SERPAPI_KEY || '';

export interface FlightResult {
  price: number;
  airline: string;
  airlineCode: string;
  stops: number;
  layovers?: string[]; // IATA codes of intermediate airports
  layoverDurations?: number[]; // connection time in minutes for each layover
  duration: string; // ISO 8601, e.g. "PT7H30M"
  departureDate: string;
  departureHour?: number;
  arrivalHour?: number;
  returnDepartureHour?: number;
  returnArrivalHour?: number;
  returnDate?: string;
  bookingUrl?: string;
  bookingToken?: string;
  seenAt?: string; // when Google Flights was checked; reused responses keep their original time
  origin?: string;
  destination?: string;
}

function minutesToIsoDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `PT${h}H${m}M` : `PT${h}H`;
}

// Maps our cabin class names to SerpAPI travel_class values
const SERPAPI_CABIN: Record<string, string> = {
  economy: '1',
  premium_economy: '2',
  business: '3',
  first: '4',
};

function shiftDate(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

async function fetchOnce(
  origin: string, destination: string,
  departureDate: string, returnDate: string | undefined,
  cabinClass: string,
  reuseSeconds: number
): Promise<{ failed: boolean; data: SerpApiFlightsResponse | null }> {
  const url = new URL('https://serpapi.com/search');
  url.searchParams.set('engine', 'google_flights');
  url.searchParams.set('departure_id', origin);
  url.searchParams.set('arrival_id', destination);
  url.searchParams.set('outbound_date', departureDate);
  if (returnDate) {
    url.searchParams.set('type', '1');
    url.searchParams.set('return_date', returnDate);
  } else {
    url.searchParams.set('type', '2');
  }
  url.searchParams.set('travel_class', SERPAPI_CABIN[cabinClass] ?? '1');
  url.searchParams.set('currency', 'USD');
  url.searchParams.set('hl', 'en');
  url.searchParams.set('gl', 'us');
  url.searchParams.set('api_key', SERPAPI_KEY);

  // Successful responses are shared between requests, so repeating a search is free.
  // Next.js serves an expired copy once before refreshing it. The time window is a header,
  // and so part of the cache key, which means a copy from an earlier window is never matched.
  const response = await fetch(url.toString(), reuseSeconds > 0
    ? {
        next: { revalidate: reuseSeconds },
        headers: { 'X-Reuse-Window': `${reuseSeconds}-${Math.floor(Date.now() / (reuseSeconds * 1000))}` },
      }
    : { cache: 'no-store' });
  if (!response.ok) {
    console.error('[serpapi]', response.status, await response.text().catch(() => ''));
    return { failed: true, data: null };
  }
  const data: SerpApiFlightsResponse = await response.json();
  if (data.error) {
    console.error('[serpapi] error:', data.error);
    return { failed: false, data: null };
  }
  return { failed: false, data };
}

export async function searchFlights(
  origin: string,
  destination: string,
  departureDate: string,
  returnDate?: string,
  cabinClass = 'economy',
  reuseSeconds = SEARCH_REUSE_SECONDS
): Promise<{ flights: FlightResult[]; pricePoints: PricePoint[] }> {
  if (!SERPAPI_KEY) {
    console.error('[serpapi] SERPAPI_KEY is not set — no live flight data will be returned');
    return { flights: [], pricePoints: [] };
  }

  try {
    // If the exact date has no indexed flights, try once more two days later. A failed
    // request (bad key, out of searches) would fail again, so it is not retried.
    let data: SerpApiFlightsResponse | null = null;
    let searchedReturn = returnDate;
    for (const offset of [0, 2]) {
      const dep = shiftDate(departureDate, offset);
      const ret = returnDate ? shiftDate(returnDate, offset) : undefined;
      const attempt = await fetchOnce(origin, destination, dep, ret, cabinClass, reuseSeconds);
      data = attempt.data;
      searchedReturn = ret;
      if (attempt.failed) break;
      const count = (data?.best_flights?.length ?? 0) + (data?.other_flights?.length ?? 0);
      if (count > 0) break;
    }
    if (!data) return { flights: [], pricePoints: [] };

    const itineraries = [...(data.best_flights ?? []), ...(data.other_flights ?? [])];
    const googleFlightsUrl = data.search_metadata?.google_flights_url;

    const flights: FlightResult[] = itineraries
      .filter((it) => (it.price ?? 0) > 0)
      .map((it) => {
        const firstLeg = it.flights?.[0];
        const lastLeg = it.flights?.[it.flights.length - 1];
        const flightNum = firstLeg?.flight_number ?? '';
        const airlineCode = flightNum.split(' ')[0] ?? '';
        const layoverCodes = it.layovers
          ?.map((l) => l.id)
          .filter((id): id is string => Boolean(id));
        const layoverDurations = it.layovers
          ?.map((l) => l.duration)
          .filter((d): d is number => typeof d === 'number');
        const arrivalHour = lastLeg?.arrival_airport?.time
          ? parseInt(lastLeg.arrival_airport.time.split(' ')[1]?.split(':')[0] ?? '0', 10)
          : undefined;
        const durationHours = Math.round((it.total_duration ?? 0) / 60);
        const returnDepartureHour = returnDate && arrivalHour !== undefined
          ? (arrivalHour + 2) % 24
          : undefined;
        const returnArrivalHour = returnDepartureHour !== undefined
          ? (returnDepartureHour + durationHours) % 24
          : undefined;

        return {
          price: it.price,
          airline: firstLeg?.airline ?? '',
          airlineCode,
          stops: Math.max(0, (it.flights?.length ?? 1) - 1),
          layovers: layoverCodes && layoverCodes.length > 0 ? layoverCodes : undefined,
          layoverDurations: layoverDurations && layoverDurations.length > 0 ? layoverDurations : undefined,
          duration: minutesToIsoDuration(it.total_duration ?? 0),
          departureDate: firstLeg?.departure_airport?.time?.split(' ')[0] ?? departureDate,
          departureHour: firstLeg?.departure_airport?.time
            ? parseInt(firstLeg.departure_airport.time.split(' ')[1]?.split(':')[0] ?? '0', 10)
            : undefined,
          arrivalHour,
          returnDate: searchedReturn,
          returnDepartureHour,
          returnArrivalHour,
          bookingUrl: googleFlightsUrl,
          bookingToken: it.booking_token,
          seenAt: data.search_metadata?.created_at,
        };
      })
      .sort((a, b) => {
        // Prefer fewer stops; only break ties on price (with a $60/stop penalty)
        const aEff = a.price + a.stops * 60;
        const bEff = b.price + b.stops * 60;
        return aEff - bEff;
      });

    const pricePoints: PricePoint[] = [];
    if (data.price_insights?.price_history) {
      for (const [ts, price] of data.price_insights.price_history) {
        const d = new Date(ts);
        const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        pricePoints.push({ month, price });
      }
    }

    return { flights, pricePoints };
  } catch (err) {
    console.error('[serpapi]', err);
    return { flights: [], pricePoints: [] };
  }
}
