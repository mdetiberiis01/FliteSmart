import { NextRequest, NextResponse } from 'next/server';
import { ticketFits } from '@/lib/booking/aviasales-ticket';
import { aviasalesSearchUrl, type FlightSearch } from '@/lib/booking/aviasales-url';
import { googleFlightsUrl } from '@/lib/booking/google-flights-url';
import { hasBookingPartner, type BookingPlacement } from '@/lib/booking/booking-link';
import { createPartnerLink } from '@/lib/booking/partner-link';

const PLACEMENTS: BookingPlacement[] = ['results', 'saved', 'home', 'alert_email'];

/**
 * Sends a booking click to the partner. The destination is always built here from the
 * search details, never taken from the request, so this can't redirect to other sites. A ticket
 * is used only if it has the expected form and matches the route and dates.
 */
export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const search: FlightSearch = {
    origin: query.get('from') ?? '',
    destination: query.get('to') ?? '',
    departureDate: query.get('depart') ?? '',
    returnDate: query.get('return') || undefined,
    cabinClass: query.get('cabin') ?? 'economy',
    travelers: Number(query.get('adults') ?? 1),
  };
  const place = PLACEMENTS.find((p) => p === query.get('place')) ?? 'results';

  const ticket = query.get('ticket') ?? '';
  const partnerPage = aviasalesSearchUrl(search, ticketFits(ticket, search) ? ticket : undefined);
  if (!partnerPage) {
    // For example an alert email opened after the flight has left.
    return redirect(new URL('/', req.nextUrl.origin).toString());
  }
  if (!hasBookingPartner()) return redirect(googleFlightsUrl(search));

  const partnerLink = await createPartnerLink(partnerPage, place);
  console.log(`[book] ${place} ${search.origin}-${search.destination} ${partnerLink ? 'partner' : 'untracked'}`);
  // Without a partner link the visitor still reaches the search they asked for.
  return redirect(partnerLink ?? partnerPage);
}

function redirect(url: string) {
  return NextResponse.redirect(url, { status: 302, headers: { 'Cache-Control': 'no-store' } });
}
