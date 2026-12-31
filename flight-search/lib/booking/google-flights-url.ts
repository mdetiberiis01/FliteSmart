import type { FlightLeg, FlightSegment } from '@/types/search';
import type { FlightSearch } from './aviasales-url';

/**
 * Google Flights links carry the search, and any flights already chosen, in `tfs`: a protocol
 * buffer in URL-safe base64. Google doesn't document it. The field numbers below come from
 * links its own site makes, checked in a browser on 2026-12-31. If Google changes them, the
 * link still opens Google Flights, but without the flight chosen.
 */
const SEAT: Record<string, number> = { economy: 1, premium_economy: 2, business: 3, first: 4 };

function varint(value: number): number[] {
  const bytes: number[] = [];
  for (; value > 127; value = Math.floor(value / 128)) bytes.push((value % 128) | 128);
  return [...bytes, value];
}
const number = (field: number, value: number) => [...varint(field * 8), ...varint(value)];
const message = (field: number, body: number[]) => [...varint(field * 8 + 2), ...varint(body.length), ...body];
const text = (field: number, value: string) => message(field, Array.from(value, (c) => c.charCodeAt(0)));

const airport = (field: number, code: string) => message(field, [...number(1, 1), ...text(2, code)]);

function direction(date: string, from: string, to: string, chosen: FlightSegment[] = []): number[] {
  return message(3, [
    ...text(2, date),
    ...chosen.flatMap((s) => message(4, [
      ...text(1, s.from), ...text(2, s.date), ...text(3, s.to), ...text(5, s.airline), ...text(6, s.number),
    ])),
    ...airport(13, from),
    ...airport(14, to),
  ]);
}

/** The flights to choose in Google Flights, or undefined unless they make up the whole leg. */
function chosenFlights(leg: Pick<FlightLeg, 'segments'> | undefined, from: string, to: string, date: string) {
  const segments = leg?.segments;
  if (!segments?.length) return undefined;
  const matches = segments[0].from === from && segments[0].date === date && segments[segments.length - 1].to === to;
  return matches ? segments : undefined;
}

/**
 * Opens Google Flights on this flight. A one-way flight, or a round trip with a known return,
 * opens on its booking options. With only the outbound flight known, it is already chosen and
 * the page lists return flights with round-trip prices. With neither, it opens the search.
 */
export function googleFlightsUrl(
  search: FlightSearch,
  outbound?: Pick<FlightLeg, 'segments'>,
  inbound?: Pick<FlightLeg, 'segments'>
): string {
  const { origin, destination, departureDate, returnDate, cabinClass = 'economy', travelers = 1 } = search;
  const out = chosenFlights(outbound, origin, destination, departureDate);
  const back = out && returnDate ? chosenFlights(inbound, destination, origin, returnDate) : undefined;

  const bytes = [
    ...number(1, 28),
    ...number(2, 2),
    ...direction(departureDate, origin, destination, out),
    ...(returnDate ? direction(returnDate, destination, origin, back) : []),
    ...Array.from({ length: travelers }, () => number(8, 1)).flat(), // one adult each
    ...number(9, SEAT[cabinClass] ?? 1),
    ...number(14, 1),
    ...message(16, [8, ...Array(9).fill(255), 1]), // field 1 = -1, no price limit
    ...number(19, returnDate ? 1 : 2),
  ];
  const tfs = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const page = out && (back || !returnDate) ? 'booking' : 'search';
  // Same language, country and currency as our own lookups, so the prices match.
  return `https://www.google.com/travel/flights/${page}?tfs=${tfs}&hl=en&gl=us&curr=USD`;
}
