import type { FlightSearch } from './aviasales-url';

/** One direction of a ticket. Times are local to each airport, as "YYYY-MM-DDTHH:MM". */
export interface TicketLeg {
  departure: string;
  arrival: string;
  minutes: number;
  airports: string[];
}

// The `t` value in an Aviasales link names one ticket: airline, then for each direction the
// departure, arrival, minutes and airports, then a hash and a price that only Aviasales can make.
const LEG = String.raw`\d{26}(?:[A-Z]{3}){2,8}`;
const TICKET = new RegExp(`^[A-Z0-9]{2}(${LEG})(${LEG})?_[0-9a-f]{32}_\\d{1,9}$`);

function toLeg(text: string): TicketLeg {
  // The numbers are local clock times written as if they were UTC.
  const time = (start: number) => new Date(Number(text.slice(start, start + 10)) * 1000).toISOString().slice(0, 16);
  return {
    departure: time(0),
    arrival: time(10),
    minutes: Number(text.slice(20, 26)),
    airports: text.slice(26).match(/.{3}/g) ?? [],
  };
}

export function readTicket(ticket: string): { outbound: TicketLeg; inbound?: TicketLeg } | null {
  const match = TICKET.exec(ticket);
  if (!match) return null;
  return { outbound: toLeg(match[1]), inbound: match[2] ? toLeg(match[2]) : undefined };
}

/** True when the ticket is for exactly this route and these dates. */
export function ticketFits(ticket: string, search: FlightSearch): boolean {
  const legs = readTicket(ticket);
  if (!legs || (search.cabinClass ?? 'economy') !== 'economy') return false;
  const flies = (leg: TicketLeg | undefined, from: string, to: string, date?: string) =>
    leg?.airports[0] === from && leg.airports.at(-1) === to && leg.departure.slice(0, 10) === date;
  return flies(legs.outbound, search.origin, search.destination, search.departureDate)
    && (search.returnDate
      ? flies(legs.inbound, search.destination, search.origin, search.returnDate)
      : !legs.inbound);
}
