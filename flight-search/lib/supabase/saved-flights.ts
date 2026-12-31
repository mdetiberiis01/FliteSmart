import type { SearchResult } from '@/types/search';
import { getSupabase } from './client';

export type TripType = 'roundtrip' | 'oneway';

/** What a flight looked like when it was saved. Provider tokens are left out because they expire. */
export type SavedDetails = Pick<
  SearchResult,
  | 'destinationCity' | 'destinationCountry' | 'currency' | 'airline' | 'airlineCode' | 'stops'
  | 'layovers' | 'layoverDurations' | 'duration' | 'departureTime' | 'arrivalTime' | 'arrivalDayOffset'
  | 'departureHour' | 'arrivalHour' | 'returnLeg' | 'segments' | 'bookingUrl'
  | 'aviasalesTicket'
>;

export interface NewSavedFlight {
  flight_key: string;
  origin: string;
  destination: string;
  departure_date: string;
  return_date: string | null;
  price: number;
  cabin_class: string;
  travelers: number;
  details: SavedDetails;
}

export interface SavedFlight extends NewSavedFlight {
  id: string;
  created_at: string;
}

export interface SaveOptions {
  cabinClass?: string;
  travelers?: number;
  tripType?: TripType;
}

export function toSavedFlight(result: SearchResult, options: SaveOptions = {}): NewSavedFlight {
  const { cabinClass = 'economy', travelers = 1, tripType = 'roundtrip' } = options;
  const returnDate = tripType === 'oneway' ? null : result.returnDate ?? null;
  return {
    // The same flight found by a later search has the same key, so its button shows as saved.
    flight_key: [
      result.origin, result.destination, result.departureDate, returnDate ?? 'oneway',
      result.airlineCode, cabinClass, travelers,
    ].join('|'),
    origin: result.origin,
    destination: result.destination,
    departure_date: result.departureDate,
    return_date: returnDate,
    price: result.price,
    cabin_class: cabinClass,
    travelers,
    details: {
      destinationCity: result.destinationCity,
      destinationCountry: result.destinationCountry,
      currency: result.currency,
      airline: result.airline,
      airlineCode: result.airlineCode,
      stops: result.stops,
      layovers: result.layovers,
      layoverDurations: result.layoverDurations,
      duration: result.duration,
      departureTime: result.departureTime,
      arrivalTime: result.arrivalTime,
      arrivalDayOffset: result.arrivalDayOffset,
      departureHour: result.departureHour,
      arrivalHour: result.arrivalHour,
      returnLeg: returnDate ? result.returnLeg : undefined,
      segments: result.segments,
      bookingUrl: result.bookingUrl,
      // Opens the ticket the saved price is for. Google prices have none, and open Google Flights.
      aviasalesTicket: result.aviasalesTicket,
    },
  };
}

/** Rebuilds a search result, so saved flights use the same booking link and layout as results. */
export function toSearchResult(flight: SavedFlight): SearchResult {
  return {
    ...flight.details,
    id: flight.id,
    origin: flight.origin,
    destination: flight.destination,
    destinationName: flight.details.destinationCity,
    departureDate: flight.departure_date,
    returnDate: flight.return_date ?? undefined,
    price: flight.price,
    historicalLow: null,
    avg12m: null,
    dealRating: 'unknown',
    dealPercent: null,
    priceHistory: [],
    dataSource: 'saved',
  };
}

/** Thrown when migration 0002 has not been run on the database yet. */
export class SavedFlightsUnavailableError extends Error {
  constructor() {
    super('Saved flights are not available yet');
  }
}

function check(error: { code?: string; message: string } | null) {
  if (!error) return;
  if (error.code === 'PGRST205' || error.code === '42P01') throw new SavedFlightsUnavailableError();
  throw new Error(error.message);
}

export async function listSavedFlights(): Promise<SavedFlight[]> {
  const { data, error } = await getSupabase()
    .from('saved_flights')
    .select('id, flight_key, origin, destination, departure_date, return_date, price, cabin_class, travelers, details, created_at')
    .order('created_at', { ascending: false });
  check(error);
  return ((data ?? []) as SavedFlight[]).map((row) => ({ ...row, price: Number(row.price) }));
}

export async function insertSavedFlight(flight: NewSavedFlight): Promise<void> {
  const { error } = await getSupabase()
    .from('saved_flights')
    .upsert(flight, { onConflict: 'user_id,flight_key', ignoreDuplicates: true });
  check(error);
}

export async function deleteSavedFlight(flightKey: string): Promise<void> {
  const { error } = await getSupabase().from('saved_flights').delete().eq('flight_key', flightKey);
  check(error);
}
