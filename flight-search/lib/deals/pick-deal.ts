import type { FlightResult } from '../serpapi/flight-search';

/** With fewer dates than this to compare, the typical price isn't worth quoting. */
export const MIN_DATES = 6;
/** A fare has to be this far below the typical one to be called a deal. */
export const MIN_PERCENT_BELOW = 15;

export interface PickedDeal {
  fare: FlightResult;
  /** The middle price across every date found. */
  typicalPrice: number;
  percentBelow: number;
}

function median(prices: number[]): number {
  const sorted = [...prices].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The cheapest date for one trip, if it really is well below what the other dates cost. */
export function pickDeal(fares: FlightResult[]): PickedDeal | null {
  if (fares.length < MIN_DATES) return null;
  const fare = fares.reduce((a, b) => (b.price < a.price ? b : a));
  const typicalPrice = Math.round(median(fares.map((f) => f.price)));
  const percentBelow = Math.round((1 - fare.price / typicalPrice) * 100);
  return percentBelow >= MIN_PERCENT_BELOW ? { fare, typicalPrice, percentBelow } : null;
}
