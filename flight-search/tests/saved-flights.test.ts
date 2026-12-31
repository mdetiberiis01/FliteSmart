import { describe, expect, it } from 'vitest';
import { alertHref, hasDeparted, priceCheckHref } from '@/lib/saved-flights/links';
import { toSavedFlight, toSearchResult, type SavedFlight } from '@/lib/supabase/saved-flights';
import type { SearchResult } from '@/types/search';

const now = new Date(2026, 11, 31, 12);
const result = {
  id: 'x', origin: 'JFK', destination: 'LHR', destinationCity: 'London', departureDate: '2027-03-02', returnDate: '2027-03-12',
  price: 412.4, airlineCode: 'BA', bookingToken: 'short-lived', priceHistory: [{ month: '2026-01', price: 1 }],
} as SearchResult;
const saved = (extra: Partial<SavedFlight> = {}): SavedFlight =>
  ({ ...toSavedFlight(result), id: 's', created_at: '2026-12-31T00:00:00Z', ...extra });
const query = (href: string | null) => Object.fromEntries(new URL(href!, 'http://x').searchParams);

describe('saved flights', () => {
  it('match the same flight at a new price, but not another date, cabin or trip type', () => {
    const key = toSavedFlight(result).flight_key;
    expect(toSavedFlight({ ...result, id: 'y', price: 300 }).flight_key).toBe(key);
    expect(toSavedFlight({ ...result, departureDate: '2027-03-03' }).flight_key).not.toBe(key);
    expect(toSavedFlight(result, { cabinClass: 'business' }).flight_key).not.toBe(key);
    expect(toSavedFlight(result, { tripType: 'oneway' }).flight_key).not.toBe(key);
  });

  it('leave out expiring tokens and price history', () => {
    expect(JSON.stringify(toSavedFlight(result))).not.toContain('short-lived');
    expect(toSearchResult(saved())).toMatchObject({ destination: 'LHR', returnDate: '2027-03-12', priceHistory: [] });
  });

  it('keep a known return flight, and never a token that could start a paid lookup', () => {
    const returnLeg = { airline: 'British Airways', airlineCode: 'BA', stops: 0, duration: 'PT8H' };
    const known = { ...result, returnLeg, departureToken: 'paid-token' };
    const restored = toSearchResult({ ...saved(), ...toSavedFlight(known) });
    expect(restored.returnLeg).toEqual(returnLeg);
    expect(restored.departureToken).toBeUndefined();
    expect(toSavedFlight(known, { tripType: 'oneway' }).details.returnLeg).toBeUndefined();
  });

  it('keep the ticket an Aviasales price is for', () => {
    const bought = { ...result, aviasalesTicket: 'ticket' };
    expect(toSearchResult({ ...saved(), ...toSavedFlight(bought) }).aviasalesTicket).toBe('ticket');
  });

  it('check the price of one date only', () => {
    expect(query(priceCheckHref(saved(), now))).toMatchObject({
      flexibility: 'custom', customDateStart: '2027-03-02', customDateEnd: '2027-03-02', tripDays: '10',
    });
    expect(priceCheckHref(saved({ departure_date: '2027-01-02' }), now)).toContain('customDateStart=2027-01-02');
    expect(priceCheckHref(saved({ departure_date: '2026-12-30' }), now)).toBeNull();
  });

  it('offer an alert just under the saved price, for economy round trips', () => {
    expect(query(alertHref(saved(), now)).maxPrice).toBe('412');
    expect(alertHref(saved({ cabin_class: 'business' }), now)).toBeNull();
    expect(alertHref(saved({ return_date: null }), now)).toBeNull();
    expect(alertHref(saved({ departure_date: '2027-01-02' }), now)).toBeNull();
  });

  it('count as departed from the day after departure', () => {
    expect(hasDeparted(saved({ departure_date: '2026-12-31' }), now)).toBe(false);
    expect(hasDeparted(saved({ departure_date: '2026-12-30' }), now)).toBe(true);
  });
});
