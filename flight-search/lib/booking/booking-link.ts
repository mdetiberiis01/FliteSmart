import type { SearchResult } from '@/types/search';
import { aviasalesSearchUrl, type FlightSearch } from './aviasales-url';
import { googleFlightsUrl } from './google-flights-url';

/** Where on the site a link was shown. Reported to the partner, so earnings can be split by it. */
export type BookingPlacement = 'results' | 'saved' | 'alert_email';

export interface BookingLink {
  url: string;
  siteName: string;
  /** True when a booking made through this link can pay us commission. */
  isPartner: boolean;
}

export interface BookingLinks {
  /** Opens the flight we show, on the site our price came from. */
  main: BookingLink;
  /** The same route and dates on a site that pays us. Its flights and prices can differ. */
  compare: BookingLink | null;
}

type Bookable = Pick<SearchResult, 'origin' | 'destination' | 'departureDate' | 'returnDate' | 'segments' | 'returnLeg'>
  & { dataSource?: string };

/** Set in next.config.ts at build time, once every Travelpayouts setting is present. */
export function hasBookingPartner(): boolean {
  return process.env.BOOKING_PARTNER === 'aviasales';
}

function partnerLink(search: FlightSearch, placement: BookingPlacement): BookingLink | null {
  if (!hasBookingPartner() || !aviasalesSearchUrl(search)) return null;
  const query = new URLSearchParams({
    from: search.origin,
    to: search.destination,
    depart: search.departureDate,
    ...(search.returnDate ? { return: search.returnDate } : {}),
    cabin: search.cabinClass ?? 'economy',
    adults: String(search.travelers ?? 1),
    place: placement,
  });
  return { url: `/api/book?${query}`, siteName: 'Aviasales', isPartner: true };
}

export function getBookingLinks(
  result: Bookable,
  cabinClass = 'economy',
  travelers = 1,
  placement: BookingPlacement = 'results'
): BookingLinks {
  const search: FlightSearch = {
    origin: result.origin,
    destination: result.destination,
    departureDate: result.departureDate,
    returnDate: result.returnDate,
    cabinClass,
    travelers,
  };
  const partner = partnerLink(search, placement);
  // The few prices that came from Aviasales are the ones to look for there.
  if (partner && result.dataSource === 'aviasales') return { main: partner, compare: null };

  const url = googleFlightsUrl(search, result, result.returnLeg);
  return { main: { url, siteName: 'Google Flights', isPartner: false }, compare: partner };
}
