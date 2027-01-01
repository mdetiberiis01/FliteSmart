/** A fare that is well below what nearby dates cost on the same route. */
export interface Deal {
  origin: string;
  destination: string;
  city: string;
  country: string;
  departureDate: string;
  returnDate?: string;
  price: number;
  airline: string;
  stops: number;
  aviasalesTicket?: string;
  foundOn: string; // YYYY-MM-DD (UTC)
  typicalPrice: number;
  percentBelow: number;
}
