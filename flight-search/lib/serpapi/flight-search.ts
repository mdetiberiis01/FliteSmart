import { SerpApiFlightItinerary, SerpApiFlightLeg, SerpApiFlightsResponse } from '@/types/serpapi';
import { FlightLeg, FlightSegment, PricePoint } from '@/types/search';
import { SEARCH_REUSE_SECONDS } from '../search/search-budget';
import { legTimes, minutesToIsoDuration, parseLocalTime } from '../search/clock';
import { providerFetch, ProviderHttpError } from '../search/provider-fetch';

const SERPAPI_KEY = process.env.SERPAPI_KEY || '';

export interface FlightResult extends FlightLeg {
  price: number;
  departureDate: string;
  returnDate?: string;
  /** Only set when the provider told us which flight comes back. Never estimated. */
  returnLeg?: FlightLeg;
  /** Lets us look up the return flights for this outbound flight, for one paid search. */
  departureToken?: string;
  bookingUrl?: string;
  bookingToken?: string;
  aviasalesTicket?: string;
  seenAt?: string; // when Google Flights was checked; reused responses keep their original time
  origin?: string;
  destination?: string;
}

/** `failed` separates "could not check" from "checked, and there are no flights". */
export interface ProviderReply {
  flights: FlightResult[];
  pricePoints: PricePoint[];
  failed?: boolean;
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

interface Lookup {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  cabinClass: string;
  departureToken?: string;
}

/** One paid search, unless the same lookup was made recently. Throws if SerpApi can't answer. */
async function fetchFlights(lookup: Lookup, reuseSeconds: number): Promise<SerpApiFlightsResponse> {
  const url = new URL('https://serpapi.com/search');
  url.searchParams.set('engine', 'google_flights');
  url.searchParams.set('departure_id', lookup.origin);
  url.searchParams.set('arrival_id', lookup.destination);
  url.searchParams.set('outbound_date', lookup.departureDate);
  if (lookup.returnDate) {
    url.searchParams.set('type', '1');
    url.searchParams.set('return_date', lookup.returnDate);
  } else {
    url.searchParams.set('type', '2');
  }
  url.searchParams.set('travel_class', SERPAPI_CABIN[lookup.cabinClass] ?? '1');
  url.searchParams.set('currency', 'USD');
  url.searchParams.set('hl', 'en');
  url.searchParams.set('gl', 'us');
  if (lookup.departureToken) url.searchParams.set('departure_token', lookup.departureToken);
  url.searchParams.set('api_key', SERPAPI_KEY);

  // Successful responses are shared between requests, so repeating a search is free.
  // Next.js serves an expired copy once before refreshing it. The time window is a header,
  // and so part of the cache key, which means a copy from an earlier window is never matched.
  const init: RequestInit = reuseSeconds > 0
    ? {
        next: { revalidate: reuseSeconds },
        headers: { 'X-Reuse-Window': `${reuseSeconds}-${Math.floor(Date.now() / (reuseSeconds * 1000))}` },
      }
    : { cache: 'no-store' };
  const request = () => providerFetch('serpapi', url.toString(), init);
  const response = await request().catch((err) => {
    // SerpApi does not charge for its own errors, so one more try is free. A bad key, an
    // empty balance or a timeout would only fail again or cost twice.
    if (err instanceof ProviderHttpError && err.status >= 500) return request();
    throw err;
  });
  const data: SerpApiFlightsResponse = await response.json();
  if (data.error) console.error('[serpapi] error:', data.error);
  return data;
}

function itinerariesOf(data: SerpApiFlightsResponse): SerpApiFlightItinerary[] {
  return [...(data.best_flights ?? []), ...(data.other_flights ?? [])].filter((it) => (it.price ?? 0) > 0);
}

/** The flight numbers of a leg, or undefined if any is missing, because part of a leg can't be booked. */
function toSegments(flights: SerpApiFlightLeg[] | undefined): FlightSegment[] | undefined {
  const segments: FlightSegment[] = [];
  for (const flight of flights ?? []) {
    const [, airline, number] = /^([A-Z0-9]{2}) ?(\d{1,4})$/.exec(flight.flight_number ?? '') ?? [];
    const from = flight.departure_airport?.id;
    const to = flight.arrival_airport?.id;
    const date = parseLocalTime(flight.departure_airport?.time).date;
    if (!airline || !from || !to || !date) return undefined;
    segments.push({ from, to, date, airline, number });
  }
  return segments.length ? segments : undefined;
}

function toLeg(it: SerpApiFlightItinerary): FlightLeg {
  const first = it.flights?.[0];
  const last = it.flights?.[it.flights.length - 1];
  const layovers = it.layovers?.map((l) => l.id).filter(Boolean);
  const layoverDurations = it.layovers?.map((l) => l.duration).filter((d) => typeof d === 'number');
  return {
    airline: first?.airline ?? '',
    airlineCode: first?.flight_number?.split(' ')[0] ?? '',
    stops: Math.max(0, (it.flights?.length ?? 1) - 1),
    layovers: layovers?.length ? layovers : undefined,
    layoverDurations: layoverDurations?.length ? layoverDurations : undefined,
    duration: minutesToIsoDuration(it.total_duration ?? 0),
    ...legTimes(first?.departure_airport?.time, last?.arrival_airport?.time),
    segments: toSegments(it.flights),
  };
}

export async function searchFlights(
  origin: string,
  destination: string,
  departureDate: string,
  returnDate?: string,
  cabinClass = 'economy',
  reuseSeconds = SEARCH_REUSE_SECONDS,
  exactDate = false
): Promise<ProviderReply> {
  if (!SERPAPI_KEY) {
    console.error('[serpapi] SERPAPI_KEY is not set — no live flight data will be returned');
    return { flights: [], pricePoints: [], failed: true };
  }

  try {
    // If the date has no indexed flights, try once more two days later, unless only that date will do.
    let data: SerpApiFlightsResponse = {};
    let searchedReturn = returnDate;
    let searchedDeparture = departureDate;
    for (const offset of exactDate ? [0] : [0, 2]) {
      searchedDeparture = shiftDate(departureDate, offset);
      searchedReturn = returnDate ? shiftDate(returnDate, offset) : undefined;
      data = await fetchFlights(
        { origin, destination, departureDate: searchedDeparture, returnDate: searchedReturn, cabinClass },
        reuseSeconds
      );
      if (itinerariesOf(data).length > 0) break;
    }

    const flights: FlightResult[] = itinerariesOf(data)
      .map((it) => ({
        ...toLeg(it),
        price: it.price,
        departureDate: parseLocalTime(it.flights?.[0]?.departure_airport?.time).date ?? searchedDeparture,
        returnDate: searchedReturn,
        departureToken: it.departure_token,
        bookingUrl: data.search_metadata?.google_flights_url,
        bookingToken: it.booking_token,
        seenAt: data.search_metadata?.created_at,
      }))
      .sort((a, b) => {
        // Prefer fewer stops; only break ties on price (with a $60/stop penalty)
        const aEff = a.price + a.stops * 60;
        const bEff = b.price + b.stops * 60;
        return aEff - bEff;
      });

    // Google's price history timestamps are in seconds.
    const pricePoints: PricePoint[] = (data.price_insights?.price_history ?? []).map(([seconds, price]) => ({
      month: new Date(seconds * 1000).toISOString().slice(0, 7),
      price,
    }));

    return { flights, pricePoints };
  } catch (err) {
    console.error('[serpapi]', err);
    return { flights: [], pricePoints: [], failed: true };
  }
}

/**
 * The cheapest return flight for one outbound flight, with the full round-trip price.
 * Costs one paid search. Returns null when Google offers no return flights; throws when
 * SerpApi can't answer.
 */
export async function findReturnFlight(
  lookup: Required<Lookup>
): Promise<{ returnLeg: FlightLeg; price: number } | null> {
  if (!SERPAPI_KEY) throw new Error('SERPAPI_KEY is not set');
  const options = itinerariesOf(await fetchFlights(lookup, SEARCH_REUSE_SECONDS));
  if (options.length === 0) return null;
  const best = options.reduce((a, b) => {
    if (a.price !== b.price) return b.price < a.price ? b : a;
    return (b.total_duration ?? Infinity) < (a.total_duration ?? Infinity) ? b : a;
  });
  return { returnLeg: toLeg(best), price: best.price };
}
