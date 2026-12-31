import type { SearchResult } from '@/types/search';
import { aviasalesSearchUrl, type FlightSearch } from './aviasales-url';

/** Where on the site a link was shown. Reported to the partner, so earnings can be split by it. */
export type BookingPlacement = 'results' | 'home' | 'saved' | 'alert_email';

export interface BookingLink {
  url: string;
  siteName: string;
  /** True when a booking made through this link can pay us commission. */
  isPartner: boolean;
}

type Bookable = Pick<SearchResult, 'origin' | 'destination' | 'departureDate' | 'returnDate' | 'bookingUrl'>;

const GOOGLE_CABIN: Record<string, string> = { economy: 'e', premium_economy: 'p', business: 'b', first: 'f' };

/** Set in next.config.ts at build time, once every Travelpayouts setting is present. */
export function hasBookingPartner(): boolean {
  return process.env.BOOKING_PARTNER === 'aviasales';
}

export function googleFlightsUrl(search: FlightSearch): string {
  const cabin = GOOGLE_CABIN[search.cabinClass ?? 'economy'] ?? 'e';
  return `https://www.google.com/flights#search;f=${search.origin};t=${search.destination};d=${search.departureDate};tt=${cabin};tc=${search.travelers ?? 1}`;
}

export function getBookingLink(
  result: Bookable,
  cabinClass = 'economy',
  travelers = 1,
  placement: BookingPlacement = 'results'
): BookingLink {
  const search: FlightSearch = {
    origin: result.origin,
    destination: result.destination,
    departureDate: result.departureDate,
    returnDate: result.returnDate,
    cabinClass,
    travelers,
  };

  if (hasBookingPartner() && aviasalesSearchUrl(search)) {
    const query = new URLSearchParams({
      from: search.origin,
      to: search.destination,
      depart: search.departureDate,
      ...(search.returnDate ? { return: search.returnDate } : {}),
      cabin: cabinClass,
      adults: String(travelers),
      place: placement,
    });
    return { url: `/api/book?${query}`, siteName: 'Aviasales', isPartner: true };
  }

  return {
    url: result.bookingUrl?.startsWith('https://www.google.com') ? result.bookingUrl : googleFlightsUrl(search),
    siteName: 'Google Flights',
    isPartner: false,
  };
}
