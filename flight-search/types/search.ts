/** What to look for. Flights when it is left out. */
export type SearchMode = 'flights' | 'hotels' | 'combo';

export interface SearchParams {
  mode?: SearchMode;
  /** Only hotels with at least this many stars. 0 or nothing allows any hotel. */
  hotelStars?: number;
  origin: string;
  originName?: string;
  /** An airport code, a region or "anywhere". For hotels, usually a place such as "Positano, Italy". */
  destination: string;
  destinationLabel?: string; // display text, e.g. "London (LHR)"
  flexibility: 'anytime' | 'spring' | 'summer' | 'fall' | 'winter' | 'custom';
  customDateStart?: string;
  customDateEnd?: string;
  tripDays?: number;
  tripType?: 'roundtrip' | 'oneway';
  travelers?: number;
  cabinClass?: 'economy' | 'premium_economy' | 'business' | 'first';
  maxBudget?: number;
}

export interface PricePoint {
  month: string; // YYYY-MM
  /** YYYY-MM-DD, when the provider gives a price for each day. */
  date?: string;
  price: number;
}

/** One flight number, as booked. */
export interface FlightSegment {
  from: string; // IATA code
  to: string;
  date: string; // YYYY-MM-DD, local to the departure airport
  airline: string; // IATA code, e.g. "FI"
  number: string; // e.g. "614"
}

/** One direction of a trip. Times are local to each airport. */
export interface FlightLeg {
  airline: string;
  airlineCode: string;
  stops: number;
  layovers?: string[]; // IATA codes of intermediate airports, e.g. ["CDG", "AMS"]
  layoverDurations?: number[]; // connection time in minutes for each layover
  duration: string; // ISO 8601, e.g. "PT7H30M"
  departureHour?: number;
  departureTime?: string; // HH:MM
  arrivalHour?: number;
  arrivalTime?: string; // HH:MM
  arrivalDayOffset?: number; // days after departure
  segments?: FlightSegment[]; // every flight in order, when the provider names them all
}

export interface SearchResult extends FlightLeg {
  id: string;
  origin: string;
  destination: string;
  destinationName: string;
  destinationCity: string;
  destinationCountry: string;
  departureDate: string;
  returnDate?: string;
  price: number;
  currency: string;
  /** Only present when a provider told us the return flight. Never estimated. */
  returnLeg?: FlightLeg;
  /** Looks up the return flight on request, for one paid search. See useReturnLeg. */
  departureToken?: string;
  bookingUrl?: string;
  bookingToken?: string;
  /** Names the Aviasales ticket this price is for. See readTicket. */
  aviasalesTicket?: string;
  historicalLow: number | null;
  avg12m: number | null;
  dealRating: 'great' | 'good' | 'fair' | 'above-average' | 'unknown';
  dealPercent: number | null;
  priceHistory: PricePoint[];
  dataSource: string;
}

export interface FlightOffer {
  id: string;
  price: number;
  currency: string;
  airline: string;
  airlineCode: string;
  stops: number;
  duration: string;
  departureDate: string;
  returnDate?: string;
  origin: string;
  destination: string;
  bookingUrl?: string;
}
