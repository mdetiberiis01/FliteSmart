/** A fare that is well below what other dates cost on the same route. */
export interface Deal {
  origin: string;
  destination: string;
  city: string;
  departureDate: string;
  returnDate?: string;
  price: number;
  airline: string;
  stops: number;
  aviasalesTicket?: string;
  foundOn: string; // YYYY-MM-DD, or a full time
  typicalPrice: number;
  percentBelow: number;
}
