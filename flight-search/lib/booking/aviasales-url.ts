export interface FlightSearch {
  origin: string;
  destination: string;
  departureDate: string; // YYYY-MM-DD
  returnDate?: string;
  cabinClass?: string;
  travelers?: number;
}

// Economy has no letter in Aviasales links.
const CABIN: Record<string, string> = { economy: '', premium_economy: 'w', business: 'c', first: 'f' };
const DAY_MS = 24 * 60 * 60 * 1000;

/** YYYY-MM-DD to DDMM, or null if it is not a real date. */
function dayMonth(date: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  return match[3] + match[2];
}

/**
 * The Aviasales results page for a search, or null when their link format can't express it.
 * With a ticket, that ticket opens on top of the results. Check it with `ticketFits` first.
 * Format: https://support.travelpayouts.com/hc/en-us/articles/5711895629714
 */
export function aviasalesSearchUrl(search: FlightSearch, ticket?: string, now = new Date()): string | null {
  const { origin, destination, departureDate, returnDate, cabinClass = 'economy', travelers = 1 } = search;
  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination) || origin === destination) return null;
  if (!Number.isInteger(travelers) || travelers < 1 || travelers > 9) return null;
  if (!Object.hasOwn(CABIN, cabinClass)) return null;

  const depart = dayMonth(departureDate);
  const back = returnDate ? dayMonth(returnDate) : '';
  if (depart === null || back === null) return null;
  if (returnDate && returnDate < departureDate) return null;

  // Links carry no year, so a date in the past or most of a year away would open the wrong one.
  const today = now.toISOString().slice(0, 10);
  const latest = new Date(now.getTime() + 360 * DAY_MS).toISOString().slice(0, 10);
  if (departureDate < today || (returnDate ?? departureDate) > latest) return null;

  return `https://www.aviasales.com/search/${origin}${depart}${destination}${back}${CABIN[cabinClass]}${travelers}${ticket ? `?t=${ticket}` : ''}`;
}
