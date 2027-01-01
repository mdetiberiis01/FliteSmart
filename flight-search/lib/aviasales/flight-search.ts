import type { FlightResult } from '../serpapi/flight-search';
import type { FlightLeg } from '@/types/search';
import { readTicket, ticketFits, type TicketLeg } from '../booking/aviasales-ticket';
import { legTimes, minutesToIsoDuration } from '../search/clock';
import { providerFetch } from '../search/provider-fetch';
import { airlineName } from './airline-names';

/**
 * Prices that other people's searches on Aviasales found. Free, economy only, and each one
 * links to its own ticket. Busy routes have many dates in the next two months, others few.
 * API: https://support.travelpayouts.com/hc/en-us/articles/203956163
 */
const API_URL = 'https://api.travelpayouts.com/aviasales/v3/grouped_prices';
const REUSE_SECONDS = 20 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Days away: exactly this many, or anything in a range. */
type TripLength = number | { min: number; max: number };

interface Offer {
  origin_airport: string;
  destination_airport: string;
  price: number;
  airline: string;
  departure_at: string;
  return_at?: string;
  transfers: number;
  return_transfers?: number;
  link: string;
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * True if the price was found today or yesterday (UTC), so it is under two days old. The API
 * also returns prices up to a week old, and those were often 30% or more too low.
 */
function isFresh(foundOn: string | undefined, now: Date): foundOn is string {
  return foundOn !== undefined && foundOn >= addDays(now.toISOString().slice(0, 10), -1);
}

/** The day (UTC) someone's search found this price. */
function dayFound(link: URL): string | undefined {
  const [, day, month, year] = /^(\d{2})(\d{2})(\d{4})$/.exec(link.searchParams.get('search_date') ?? '') ?? [];
  return year && `${year}-${month}-${day}`;
}

function toLeg(leg: TicketLeg, stops: number, airlineCode: string): FlightLeg {
  const layovers = leg.airports.slice(1, -1);
  return {
    airline: airlineName(airlineCode),
    airlineCode,
    stops,
    // Changing airports adds a code, and then the list no longer matches the stops.
    layovers: layovers.length > 0 && layovers.length === stops ? layovers : undefined,
    duration: minutesToIsoDuration(leg.minutes),
    ...legTimes(leg.departure, leg.arrival),
  };
}

function toFlight(offer: Offer, origin: string, destination: string, trip: TripLength | undefined, now: Date): FlightResult | null {
  if (!(offer.price > 0) || !offer.link || !offer.departure_at || !offer.airline) return null;
  const link = new URL(offer.link, 'https://www.aviasales.com');
  const ticket = link.searchParams.get('t') ?? '';
  const legs = readTicket(ticket);
  const foundOn = dayFound(link);
  if (!legs || !isFresh(foundOn, now)) return null;

  const departureDate = offer.departure_at.slice(0, 10);
  const returnDate = trip === undefined ? undefined
    : typeof trip === 'number' ? addDays(departureDate, trip) : offer.return_at?.slice(0, 10);
  if (trip !== undefined && !returnDate) return null;
  // Also drops other airports in the same city, because results name the airports searched for.
  if (!ticketFits(ticket, { origin, destination, departureDate, returnDate })) return null;

  return {
    ...toLeg(legs.outbound, offer.transfers ?? 0, offer.airline),
    price: offer.price,
    departureDate,
    returnDate,
    // The API doesn't name the airline that flies back.
    returnLeg: legs.inbound && toLeg(legs.inbound, offer.return_transfers ?? 0, ''),
    aviasalesTicket: ticket,
    foundOn,
    origin,
    destination,
  };
}

/**
 * The cheapest recent fare for each departure date in a month (YYYY-MM), keeping only trips of
 * the given length, or one-way flights when it is left out. Empty if Aviasales can't answer.
 */
export async function findAviasalesFares(
  origin: string,
  destination: string,
  month: string,
  trip?: TripLength
): Promise<FlightResult[]> {
  const token = process.env.AVIASALES_TOKEN?.trim();
  if (!token) return [];

  const url = new URL(API_URL);
  url.searchParams.set('origin', origin);
  url.searchParams.set('destination', destination);
  url.searchParams.set('departure_at', month);
  url.searchParams.set('currency', 'usd');
  url.searchParams.set('market', 'us');
  if (trip !== undefined) {
    const { min, max } = typeof trip === 'number' ? { min: trip, max: trip } : trip;
    url.searchParams.set('min_trip_duration', String(min));
    url.searchParams.set('max_trip_duration', String(max));
  }

  try {
    const response = await providerFetch('aviasales', url.toString(), {
      headers: { 'X-Access-Token': token },
      next: { revalidate: REUSE_SECONDS },
    });
    const body: { success?: boolean; error?: string; data?: Record<string, Offer> } = await response.json();
    if (!body.success || !body.data) {
      console.error('[aviasales]', body.error ?? 'no data');
      return [];
    }
    const now = new Date();
    return Object.values(body.data)
      .map((offer) => toFlight(offer, origin, destination, trip, now))
      .filter((flight) => flight !== null);
  } catch (err) {
    console.error('[aviasales]', err);
    return [];
  }
}
