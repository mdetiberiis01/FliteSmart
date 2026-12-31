import type { SavedFlight } from '@/lib/supabase/saved-flights';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Search looks no closer than 3 days ahead; one more day allows for time zones. */
const MIN_DAYS_AHEAD = 4;

const toTime = (date: string) => Date.parse(date + 'T00:00:00Z');

function localDate(now: Date): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

export function hasDeparted(flight: SavedFlight, now = new Date()): boolean {
  return flight.departure_date < localDate(now);
}

function tripDays(flight: SavedFlight): number {
  if (!flight.return_date) return 7;
  return Math.max(1, Math.round((toTime(flight.return_date) - toTime(flight.departure_date)) / DAY_MS));
}

/** Searches only this flight's date, which costs one paid lookup. Null when it is too soon to search. */
export function priceCheckHref(flight: SavedFlight, now = new Date()): string | null {
  if (toTime(flight.departure_date) - toTime(localDate(now)) < MIN_DAYS_AHEAD * DAY_MS) return null;
  return '/results?' + new URLSearchParams({
    origin: flight.origin,
    destination: flight.destination,
    flexibility: 'custom',
    customDateStart: flight.departure_date,
    customDateEnd: flight.departure_date,
    tripType: flight.return_date ? 'roundtrip' : 'oneway',
    tripDays: String(tripDays(flight)),
    cabinClass: flight.cabin_class,
    travelers: String(flight.travelers),
  });
}

/** Opens a new alert filled in with this trip. Alerts only cover economy round trips. */
export function alertHref(flight: SavedFlight, now = new Date()): string | null {
  if (!flight.return_date || flight.cabin_class !== 'economy' || !priceCheckHref(flight, now)) return null;
  return '/account/add-alert?' + new URLSearchParams({
    origin: flight.origin,
    destination: flight.destination,
    flexibility: 'custom',
    customDateStart: flight.departure_date,
    customDateEnd: flight.departure_date,
    tripDays: String(tripDays(flight)),
    maxPrice: String(Math.floor(flight.price)),
  });
}

export function bookingHref(flight: SavedFlight): string {
  const url = flight.details.bookingUrl;
  if (url?.startsWith('https://www.google.com/')) return url;
  const dates = flight.return_date ? `${flight.departure_date} through ${flight.return_date}` : `${flight.departure_date} one way`;
  return 'https://www.google.com/travel/flights?' + new URLSearchParams({
    q: `Flights from ${flight.origin} to ${flight.destination} on ${dates}`,
  });
}
