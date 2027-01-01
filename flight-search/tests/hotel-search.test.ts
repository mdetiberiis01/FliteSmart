import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchParams } from '@/types/search';
import type { StayResult } from '@/types/stay';
import { googleHotelUrl } from '@/lib/hotels/google-hotels-url';

interface Call { engine: string; query: URLSearchParams }
type Reply = { status?: number; body: unknown };

const hotel = (name: string, total: number, extra: object = {}) => ({
  type: 'hotel', name, property_token: `token-${name}`, extracted_hotel_class: 3, overall_rating: 4.1,
  rate_per_night: { extracted_lowest: 100 }, total_rate: { extracted_lowest: total - 50, extracted_after_taxes_fees: total }, ...extra,
});
const flight = (price: number, depart: string, arrive = `${depart} 17:00`) => ({
  best_flights: [{ price, total_duration: 480, flights: [{ airline: 'Test Air', flight_number: 'TA 1', departure_airport: { time: `${depart} 09:00` }, arrival_airport: { time: arrive } }] }],
});

/** Answers SerpApi lookups with the given functions, and records them. */
async function setup(answer: { flights?: (q: URLSearchParams) => Reply; hotels?: (q: URLSearchParams) => Reply } = {}) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.host !== 'serpapi.com') throw new Error('unexpected request to ' + url.host);
    const query = url.searchParams;
    const engine = query.get('engine')!;
    calls.push({ engine, query });
    const reply = engine === 'google_hotels'
      ? answer.hotels?.(query) ?? { body: { properties: [hotel('A', 700)] } }
      : answer.flights?.(query) ?? { body: flight(400, query.get('outbound_date')!) };
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  }));
  const { searchStays, searchCombos } = await import('@/lib/hotels/stay-search');
  const run = async (search: typeof searchStays, params: Partial<SearchParams>) => {
    const stays: StayResult[] = [];
    let coverage = { checked: -1, planned: -1 };
    await search(
      { origin: 'JFK', destination: 'LHR', flexibility: 'anytime', tripDays: 7, travelers: 1, ...params },
      (batch) => stays.push(...batch),
      (c) => { coverage = c; }
    );
    stays.sort((a, b) => a.total - b.total);
    return { stays, coverage };
  };
  return {
    calls,
    count: (engine: string) => calls.filter((c) => c.engine === engine).length,
    hotels: (params: Partial<SearchParams> = {}) => run(searchStays, params),
    combos: (params: Partial<SearchParams> = {}) => run(searchCombos, params),
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: new Date('2027-01-01T12:00:00Z'), toFake: ['Date'] });
  for (const key of ['TEQUILA_API_KEY', 'AMADEUS_CLIENT_ID', 'AMADEUS_CLIENT_SECRET', 'AVIASALES_TOKEN']) vi.stubEnv(key, '');
  vi.stubEnv('SERPAPI_KEY', 'test-key');
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
  vi.doMock('@/lib/supabase/price-cache', () => ({ savePriceSnapshots: vi.fn(), updatePriceSummary: vi.fn() }));
  vi.doMock('@/lib/supabase/route-fares', () => ({ saveRouteFares: vi.fn() }));
});
afterEach(() => vi.useRealTimers());

describe('paid lookups', () => {
  it('uses at most 12 for hotels in one city, and covers every month', async () => {
    const { calls, hotels } = await setup();
    const { stays } = await hotels();
    expect(calls).toHaveLength(12);
    expect(new Set(stays.map((s) => s.checkIn.slice(0, 7))).size).toBe(11);
  });

  it('uses at most 18 for hotels anywhere', async () => {
    const { calls, hotels } = await setup();
    await hotels({ destination: 'anywhere' });
    expect(calls).toHaveLength(18);
  });

  it('searches a town without an airport by its own name', async () => {
    const { calls, hotels } = await setup();
    const { stays } = await hotels({ destination: 'Positano, Italy', destinationLabel: 'Positano, Italy' });
    expect(calls).toHaveLength(12);
    expect(new Set(calls.map((c) => c.query.get('q')))).toEqual(new Set(['hotels in Positano, Italy']));
    expect(stays[0]).toMatchObject({ destinationCity: 'Positano', destinationCountry: 'Italy' });
  });

  it('does not take a city for the region in its country’s name', async () => {
    const { calls, hotels } = await setup();
    await hotels({ destination: 'Cape Town, South Africa' });
    expect(new Set(calls.map((c) => c.query.get('q')))).toEqual(new Set(['hotels in Cape Town, South Africa']));
  });

  it('treats a city with several airports as one place', async () => {
    const { calls, hotels } = await setup();
    const { stays } = await hotels({ destination: 'London' });
    expect(calls).toHaveLength(12);
    expect(new Set(stays.map((s) => s.destination))).toEqual(new Set(['LHR']));
    const combo = await setup();
    await combo.combos({ destination: 'London' });
    expect([combo.count('google_flights'), combo.count('google_hotels')]).toEqual([12, 12]);
  });

  it('uses at most 24 for a combo to one city and 36 to anywhere', async () => {
    const one = await setup();
    await one.combos();
    expect([one.count('google_flights'), one.count('google_hotels')]).toEqual([12, 12]);
    const any = await setup();
    await any.combos({ destination: 'anywhere' });
    expect([any.count('google_flights'), any.count('google_hotels')]).toEqual([18, 18]);
  });

  it('pays for no hotel on dates without a flight', async () => {
    const { count, combos } = await setup({ flights: () => ({ body: {} }) });
    const { stays, coverage } = await combos();
    expect(stays).toHaveLength(0);
    expect(count('google_hotels')).toBe(0);
    expect(coverage.checked).toBe(coverage.planned);
  });
});

describe('hotels', () => {
  const march = { flexibility: 'custom' as const, customDateStart: '2027-03-02', customDateEnd: '2027-03-02' };

  it('ranks by the price with taxes, and leaves out hotels whose taxes are unknown', async () => {
    const { hotels } = await setup({ hotels: () => ({ body: { properties: [
      hotel('NoTaxes', 0, { total_rate: { extracted_lowest: 300 } }), hotel('Dear', 900), hotel('Cheap', 500),
      hotel('Flat', 100, { type: 'vacation rental' }),
    ] } }) });
    const { stays: [stay] } = await hotels(march);
    expect(stay.hotels.map((h) => h.name)).toEqual(['Cheap', 'Dear']);
    expect(stay).toMatchObject({ checkIn: '2027-03-02', checkOut: '2027-03-09', nights: 7, total: 500 });
  });

  it('says so when only prices before taxes are known', async () => {
    const { hotels } = await setup({ hotels: () => ({ body: { properties: [hotel('A', 0, { total_rate: { extracted_lowest: 300 } })] } }) });
    const { stays: [stay] } = await hotels(march);
    expect(stay.hotels[0]).toMatchObject({ stayPrice: 300, taxesIncluded: false });
  });

  it('prices a group of 3 as two rooms, and asks for the chosen hotel class', async () => {
    const { calls, hotels } = await setup();
    const { stays: [stay] } = await hotels({ ...march, travelers: 3, hotelStars: 4 });
    expect(calls[0].query.get('adults')).toBe('2');
    expect(calls[0].query.get('hotel_class')).toBe('4,5');
    expect(stay).toBeUndefined(); // the 3-star hotel is not good enough
    const { stays: [anyClass] } = await hotels({ ...march, travelers: 3 });
    expect(anyClass).toMatchObject({ rooms: 2, total: 1400 });
  });

  it('reports dates it could not check', async () => {
    const { hotels } = await setup({ hotels: () => ({ status: 429, body: { error: 'out of searches' } }) });
    expect((await hotels()).coverage).toEqual({ checked: 0, planned: 12 });
  });
});

describe('flight + hotel', () => {
  it('finds the lowest total, even when neither part is the cheapest', async () => {
    const day = (q: URLSearchParams, name: string) => q.get(name)!.slice(0, 7);
    const flights: Record<string, number> = { '2027-03': 200, '2027-04': 300, '2027-05': 600 };
    const stays: Record<string, number> = { '2027-03': 900, '2027-04': 600, '2027-05': 500 };
    const { combos } = await setup({
      flights: (q) => ({ body: flight(flights[day(q, 'outbound_date')], q.get('outbound_date')!) }),
      hotels: (q) => ({ body: { properties: [hotel('A', stays[day(q, 'check_in_date')])] } }),
    });
    const { stays: [best] } = await combos({ flexibility: 'custom', customDateStart: '2027-03-09', customDateEnd: '2027-05-20' });
    expect(best.total).toBe(900);
    expect(best.flight!.departureDate.slice(0, 7)).toBe('2027-04');
  });

  it('checks in when an overnight flight lands, and counts one ticket each', async () => {
    const { combos } = await setup({ flights: () => ({ body: flight(400, '2027-03-02', '2027-03-03 06:00') }) });
    const { stays: [stay] } = await combos({ flexibility: 'custom', customDateStart: '2027-03-02', customDateEnd: '2027-03-02', travelers: 2 });
    expect(stay).toMatchObject({ checkIn: '2027-03-03', checkOut: '2027-03-09', nights: 6, rooms: 1, total: 400 * 2 + 700 });
  });

  it('includes the night before when the flight lands just after midnight', async () => {
    const { combos } = await setup({ flights: () => ({ body: flight(400, '2027-03-02', '2027-03-03 00:30') }) });
    const { stays: [stay] } = await combos({ flexibility: 'custom', customDateStart: '2027-03-02', customDateEnd: '2027-03-02' });
    expect(stay).toMatchObject({ checkIn: '2027-03-02', nights: 7 });
  });

  it('ranks totals that may be missing taxes after full ones', async () => {
    const { byTotal } = await import('@/lib/hotels/totals');
    const stay = (total: number, taxesIncluded: boolean) => ({ total, hotels: [{ taxesIncluded }] }) as StayResult;
    expect([stay(480, false), stay(600, true), stay(500, true)].sort(byTotal).map((s) => s.total)).toEqual([500, 600, 480]);
  });

  it('reports dates whose hotels could not be checked', async () => {
    const { combos } = await setup({ hotels: () => ({ status: 429, body: {} }) });
    expect((await combos()).coverage).toEqual({ checked: 0, planned: 12 });
  });

  it('pairs the cheapest Aviasales fare near each date with one hotel lookup', async () => {
    vi.doMock('@/lib/aviasales/flight-search', () => ({
      findAviasalesFares: async (_o: string, _d: string, month: string) => (month === '2027-03'
        ? [['2027-03-09', 250], ['2027-03-11', 220]].map(([departureDate, price]) => ({
            departureDate, price, returnDate: '2027-03-18', airline: 'X', airlineCode: 'XX', stops: 0, duration: 'PT7H',
          }))
        : []),
    }));
    const { count, combos } = await setup();
    const { stays: [stay] } = await combos({ flexibility: 'custom', customDateStart: '2027-03-08', customDateEnd: '2027-03-12' });
    expect([count('google_flights'), count('google_hotels')]).toEqual([0, 1]);
    expect(stay.flight).toMatchObject({ departureDate: '2027-03-11', price: 220 });
    vi.doUnmock('@/lib/aviasales/flight-search');
  });
});

it('links to the hotel, dates and guests, the way Google writes them', () => {
  // Opened in a browser on 2027-01-01: The Z Hotel City, Apr 14 to 20, 2 guests, on its prices.
  const url = new URL(googleHotelUrl(
    { token: 'ChoIspD5-K71tfbjARoNL2cvMTFid2QwMXQ3dBAB', name: 'The Z Hotel City', city: 'London' },
    { checkIn: '2027-04-14', checkOut: '2027-04-20', nights: 6, adults: 2 }
  ));
  expect(url.searchParams.get('qs')).toBe('MihDaG9Jc3BENS1LNzF0ZmJqQVJvTkwyY3ZNVEZpZDJRd01YUTNkQkFCOA0');
  expect(url.searchParams.get('ts')).toBe('CAESCgoCCAMKAggDEAAaGBIWEhQKBwjrDxAEGA4SBwjrDxAEGBQYBioHCgU6A1VTRA');
});
