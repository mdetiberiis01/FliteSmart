import type { SavedFlight } from '@/lib/supabase/saved-flights';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Alerts are checked once a day, so a trip sooner than this is not worth one. */
const MIN_ALERT_DAYS_AHEAD = 4;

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

/** Searches only this flight's date, which costs one paid lookup. Null once it has departed. */
export function priceCheckHref(flight: SavedFlight, now = new Date()): string | null {
  if (hasDeparted(flight, now)) return null;
  return '/results?' + new URLSearchParams({
    origin: flight.origin,
    destination: flight.destination,
    destinationLabel: flight.details.destinationCity || flight.destination,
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
  if (!flight.return_date || flight.cabin_class !== 'economy') return null;
  if (toTime(flight.departure_date) - toTime(localDate(now)) < MIN_ALERT_DAYS_AHEAD * DAY_MS) return null;
  return '/account/add-alert?' + new URLSearchParams({
    origin: flight.origin,
    destination: flight.destination,
    destinationLabel: flight.details.destinationCity || flight.destination,
    flexibility: 'custom',
    customDateStart: flight.departure_date,
    customDateEnd: flight.departure_date,
    tripDays: String(tripDays(flight)),
    // A dollar less than the saved price, so the same price does not trigger an email
    maxPrice: String(Math.max(1, Math.ceil(flight.price) - 1)),
  });
}
