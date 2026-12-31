import type { SearchResult } from '@/types/search';
import { aviasalesSearchUrl, type FlightSearch } from './aviasales-url';
import { ticketFits } from './aviasales-ticket';
import { googleFlightsUrl } from './google-flights-url';

/** Where on the site a link was shown. Reported to the partner, so earnings can be split by it. */
export type BookingPlacement = 'results' | 'saved' | 'home' | 'alert_email';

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
  & Partial<Pick<SearchResult, 'aviasalesTicket'>>;

/** Set in next.config.ts at build time, once every Travelpayouts setting is present. */
export function hasBookingPartner(): boolean {
  return process.env.BOOKING_PARTNER === 'aviasales';
}

function partnerLink(search: FlightSearch, placement: BookingPlacement, ticket?: string): BookingLink | null {
  if (!hasBookingPartner() || !aviasalesSearchUrl(search)) return null;
  const query = new URLSearchParams({
    from: search.origin,
    to: search.destination,
    depart: search.departureDate,
    ...(search.returnDate ? { return: search.returnDate } : {}),
    cabin: search.cabinClass ?? 'economy',
    adults: String(search.travelers ?? 1),
    place: placement,
    ...(ticket ? { ticket } : {}),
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
  // A price from Aviasales opens its own ticket there, even when no partner is set up to pay for it.
  const ticket = result.aviasalesTicket;
  const ticketUrl = ticket && ticketFits(ticket, search) ? aviasalesSearchUrl(search, ticket) : null;
  if (ticketUrl) {
    const main = partnerLink(search, placement, ticket)
      ?? { url: ticketUrl, siteName: 'Aviasales', isPartner: false };
    return { main, compare: null };
  }

  const partner = partnerLink(search, placement);
  const url = googleFlightsUrl(search, result, result.returnLeg);
  return { main: { url, siteName: 'Google Flights', isPartner: false }, compare: partner };
}
