import { alertDatesError } from './rules';

export interface AlertInput {
  origin: string;
  origin_name?: string;
  destination: string;
  max_price: number;
  flexibility?: string;
  custom_date_start?: string;
  custom_date_end?: string;
  trip_days?: number;
}

/** Checks an alert sent by the browser. Returns what is wrong with it, or the alert to save. */
export function readAlert(body: Record<string, unknown>): { error: string } | { alert: AlertInput } {
  const { origin, originName, destination, maxPrice, flexibility, customDateStart, customDateEnd, tripDays } = body;

  if (typeof origin !== 'string' || !/^[A-Z]{3}$/.test(origin)) return { error: 'Choose a departure airport' };
  if (typeof destination !== 'string' || !destination.trim() || destination.length > 100) return { error: 'Choose a destination' };
  const price = Number(maxPrice);
  if (!(price > 0) || price > 1_000_000) return { error: 'Enter a price above zero' };
  if (tripDays != null && !(Number.isInteger(tripDays) && Number(tripDays) >= 1 && Number(tripDays) <= 90)) {
    return { error: 'Choose a trip of 1 to 90 days' };
  }
  const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
  const dates = { flexibility: text(flexibility), customDateStart: text(customDateStart), customDateEnd: text(customDateEnd) };
  const error = alertDatesError(dates);
  if (error) return { error };

  return {
    alert: {
      origin,
      origin_name: text(originName)?.slice(0, 100),
      destination,
      max_price: price,
      flexibility: dates.flexibility,
      custom_date_start: dates.customDateStart,
      custom_date_end: dates.customDateEnd,
      trip_days: tripDays == null ? undefined : Number(tripDays),
    },
  };
}
