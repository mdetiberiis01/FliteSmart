import type { SearchResult } from '@/types/search';

const GOOGLE_CABIN: Record<string, string> = { economy: 'e', premium_economy: 'p', business: 'b', first: 'f' };

export interface BookingLink {
  url: string;
  /** Name of the site the link opens, shown next to the button. */
  siteName: string;
}

export function getBookingLink(result: SearchResult, cabinClass = 'economy', travelers = 1): BookingLink {
  const url = result.bookingUrl?.startsWith('https://www.google.com')
    ? result.bookingUrl
    : `https://www.google.com/flights#search;f=${result.origin};t=${result.destination};d=${result.departureDate};tt=${GOOGLE_CABIN[cabinClass] ?? 'e'};tc=${travelers}`;
  return { url, siteName: 'Google Flights' };
}
