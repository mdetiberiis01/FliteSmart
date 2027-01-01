import type { SearchResult } from './search';

/** One hotel, priced for one room over a whole stay. */
export interface Hotel {
  token: string; // Google's id for the hotel
  name: string;
  stars?: number; // 1 to 5
  rating?: number; // guest rating out of 5
  reviews?: number;
  imageUrl?: string;
  /** One room for the whole stay. Includes taxes and fees when `taxesIncluded` is true. */
  stayPrice: number;
  taxesIncluded: boolean;
  /** One room for one night, as Google Hotels first shows it: with fees, before taxes. */
  nightlyPrice?: number;
  /** Opens this hotel on Google Hotels with the same dates and guests. */
  bookingUrl: string;
}

/** A hotel stay, or a flight and the hotel stay that goes with it. */
export interface StayResult {
  id: string;
  destination: string; // airport code, or a place's full name when only hotels were searched
  destinationCity: string;
  destinationCountry: string;
  /** YYYY-MM-DD. With a flight, the day it lands, or the day before if it lands in the small hours. */
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  travelers: number;
  /** Cheapest first, never empty. */
  hotels: Hotel[];
  /** Only for flight + hotel. Its price is per person. */
  flight?: SearchResult;
  /** For everyone: every room, plus every plane ticket if there is a flight. Uses hotels[0]. */
  total: number;
  currency: string;
  dataSource: string; // 'demo' for sample data
}
