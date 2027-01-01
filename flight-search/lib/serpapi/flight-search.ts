import { SerpApiFlightItinerary, SerpApiFlightLeg, SerpApiFlightsResponse } from '@/types/serpapi';
import { FlightLeg, FlightSegment, PricePoint } from '@/types/search';
import { SEARCH_REUSE_SECONDS } from '../search/search-budget';
import { legTimes, minutesToIsoDuration, parseLocalTime } from '../search/clock';
import { hasSerpApiKey, serpApiSearch } from './request';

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
  foundOn?: string; // YYYY-MM-DD (UTC), the day Aviasales found this price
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

/** The lowest price, then the fewest stops. */
export function cheapestFirst(a: FlightResult, b: FlightResult): number {
  return a.price - b.price || a.stops - b.stops;
}

// Maps our cabin class names to SerpAPI travel_class values
const SERPAPI_CABIN: Record<string, string> = {
  economy: '1',
  premium_economy: '2',
  business: '3',
  first: '4',
};

interface Lookup {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  cabinClass: string;
  departureToken?: string;
}

/** One paid search, unless the same lookup was made recently. Throws if SerpApi can't answer. */
function fetchFlights(lookup: Lookup, reuseSeconds: number): Promise<SerpApiFlightsResponse> {
  return serpApiSearch<SerpApiFlightsResponse>({
    engine: 'google_flights',
    departure_id: lookup.origin,
    arrival_id: lookup.destination,
    outbound_date: lookup.departureDate,
    type: lookup.returnDate ? '1' : '2',
    ...(lookup.returnDate && { return_date: lookup.returnDate }),
    travel_class: SERPAPI_CABIN[lookup.cabinClass] ?? '1',
    ...(lookup.departureToken && { departure_token: lookup.departureToken }),
  }, reuseSeconds);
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
  reuseSeconds = SEARCH_REUSE_SECONDS
): Promise<ProviderReply> {
  if (!hasSerpApiKey()) {
    console.error('[serpapi] SERPAPI_KEY is not set — no live flight data will be returned');
    return { flights: [], pricePoints: [], failed: true };
  }

  try {
    const data = await fetchFlights({ origin, destination, departureDate, returnDate, cabinClass }, reuseSeconds);

    const flights: FlightResult[] = itinerariesOf(data)
      .map((it) => ({
        ...toLeg(it),
        price: it.price,
        departureDate: parseLocalTime(it.flights?.[0]?.departure_airport?.time).date ?? departureDate,
        returnDate,
        departureToken: it.departure_token,
        bookingUrl: data.search_metadata?.google_flights_url,
        bookingToken: it.booking_token,
        seenAt: data.search_metadata?.created_at,
      }))
      .sort(cheapestFirst);

    // One price for each of about the last 60 days. Google's timestamps are in seconds.
    const pricePoints: PricePoint[] = (data.price_insights?.price_history ?? []).map(([seconds, price]) => {
      const date = new Date(seconds * 1000).toISOString().slice(0, 10);
      return { month: date.slice(0, 7), date, price };
    });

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
  if (!hasSerpApiKey()) throw new Error('SERPAPI_KEY is not set');
  const options = itinerariesOf(await fetchFlights(lookup, SEARCH_REUSE_SECONDS));
  if (options.length === 0) return null;
  const best = options.reduce((a, b) => {
    if (a.price !== b.price) return b.price < a.price ? b : a;
    return (b.total_duration ?? Infinity) < (a.total_duration ?? Infinity) ? b : a;
  });
  return { returnLeg: toLeg(best), price: best.price };
}
