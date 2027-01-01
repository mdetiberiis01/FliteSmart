import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Reply = { status?: number; body: unknown };
const flight = {
  best_flights: [{ price: 400, total_duration: 480, flights: [{ airline: 'Test Air', flight_number: 'TA 1', departure_airport: { time: '2027-03-02 09:00' }, arrival_airport: { time: '2027-03-02 17:00' } }] }],
};

/** Counts SerpApi lookups; every other provider is left unconfigured. */
async function setup(reply: Reply = { body: flight }) {
  const calls: { url: URL; init?: { cache?: string; headers?: Record<string, string>; next?: { revalidate?: number } } }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.host !== 'serpapi.com') throw new Error('unexpected request to ' + url.host);
    calls.push({ url, init: init as never });
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  }));
  const { orchestrateSearch } = await import('@/lib/search/orchestrator');
  return { calls, orchestrateSearch };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00Z'), toFake: ['Date'] });
  for (const key of ['TEQUILA_API_KEY', 'AMADEUS_CLIENT_ID', 'AMADEUS_CLIENT_SECRET', 'AVIASALES_TOKEN']) vi.stubEnv(key, '');
  vi.stubEnv('SERPAPI_KEY', 'test-key');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.doMock('@/lib/supabase/price-cache', () => ({ savePriceSnapshots: vi.fn(), updatePriceSummary: vi.fn() }));
});
afterEach(() => vi.useRealTimers());

const anytime = { origin: 'JFK', flexibility: 'anytime' as const };

describe('paid lookups per search', () => {
  it('uses at most 18 for one destination, and still covers every month that can be booked', async () => {
    const { calls, orchestrateSearch } = await setup();
    await orchestrateSearch({ ...anytime, destination: 'LHR' });
    expect(calls).toHaveLength(18);
    expect(new Set(calls.map((c) => c.url.searchParams.get('outbound_date')!.slice(0, 7))).size).toBe(11);
  });

  it('uses at most 36 for anywhere', async () => {
    const { calls, orchestrateSearch } = await setup();
    await orchestrateSearch({ ...anytime, destination: 'anywhere' });
    expect(calls).toHaveLength(36);
  });

  it('uses 3 for a daily alert check, and different dates the next day', async () => {
    const { calls, orchestrateSearch } = await setup();
    const params = { ...anytime, destination: 'LHR' };
    await orchestrateSearch(params, undefined, { alertDay: 0 });
    expect(calls).toHaveLength(3);
    await orchestrateSearch(params, undefined, { alertDay: 1 });
    expect(new Set(calls.map((c) => c.url.searchParams.get('outbound_date'))).size).toBe(6);
  });

  it('asks for successful responses to be reused', async () => {
    const { calls, orchestrateSearch } = await setup();
    await orchestrateSearch({ ...anytime, destination: 'LHR' });
    expect(calls.every((c) => c.init?.next?.revalidate === 12 * 60 * 60)).toBe(true);
  });

  it('never matches a response from an earlier 12-hour window', async () => {
    const { calls } = await setup();
    const { searchFlights } = await import('@/lib/serpapi/flight-search');
    for (const now of ['2026-12-31T12:00:00Z', '2026-12-31T23:59:00Z', '2027-01-01T00:01:00Z']) {
      vi.setSystemTime(new Date(now));
      await searchFlights('JFK', 'LHR', '2027-03-02');
    }
    const windows = calls.map((c) => c.init?.headers?.['X-Reuse-Window']);
    expect(windows[0]).toBe(windows[1]);
    expect(windows[2]).not.toBe(windows[1]);
  });

  it('always fetches current prices for alert checks', async () => {
    const { calls, orchestrateSearch } = await setup();
    await orchestrateSearch({ ...anytime, destination: 'LHR' }, undefined, { alertDay: 0 });
    expect(calls.every((c) => c.init?.cache === 'no-store' && !c.init.next)).toBe(true);
  });
});

describe('dates searched', () => {
  const datesFor = async (params: object) => {
    const { calls, orchestrateSearch } = await setup();
    await orchestrateSearch({ ...anytime, destination: 'LHR', ...params });
    return calls.map((c) => c.url.searchParams.get('outbound_date')!).sort();
  };

  it('start this month, and stop where airlines stop selling', async () => {
    const dates = await datesFor({});
    expect(dates[0]).toBe('2027-01-05');
    expect(dates.at(-1)! <= '2027-11-19').toBe(true); // 330 days ahead, less the 7-day trip
    expect(dates.at(-1)!.slice(0, 7)).toBe('2027-11');
  });

  it('cover the whole period within one country', async () => {
    const dates = await datesFor({ destination: 'LAX' });
    expect(dates).toHaveLength(16);
    expect(dates.at(-1)!.slice(0, 7)).toBe('2027-11');
  });

  it('still include an exact day however far ahead it is', async () => {
    expect(await datesFor({ flexibility: 'custom', customDateStart: '2027-12-20', customDateEnd: '2027-12-20' })).toEqual(['2027-12-20']);
  });
});

describe('the fare shown', () => {
  it('is the cheapest, even when it has a stop', async () => {
    const leg = flight.best_flights[0].flights[0];
    const { orchestrateSearch } = await setup({ body: { best_flights: [
      { ...flight.best_flights[0], price: 520 },
      { ...flight.best_flights[0], price: 470, flights: [leg, leg] },
    ] } });
    const results = await orchestrateSearch({ ...anytime, destination: 'LHR' });
    expect(results.every((r) => r.price === 470 && r.stops === 1)).toBe(true);
  });
});

describe('fares kept for the route pages', () => {
  it('saves round-trip economy results only, with no extra lookups', async () => {
    const saveRouteFares = vi.fn();
    vi.doMock('@/lib/supabase/route-fares', () => ({ saveRouteFares }));
    const seenAt = '2026-12-31 12:00:00 UTC';
    const { calls, orchestrateSearch } = await setup({ body: { ...flight, other_flights: [{ ...flight.best_flights[0], price: 370, flights: [flight.best_flights[0].flights[0], flight.best_flights[0].flights[0]] }], search_metadata: { created_at: seenAt } } });
    const params = { ...anytime, destination: 'LHR', tripDays: 10 };
    await orchestrateSearch({ ...params, cabinClass: 'business' });
    await orchestrateSearch({ ...params, tripType: 'oneway' });
    expect(saveRouteFares).not.toHaveBeenCalled();
    calls.length = 0;
    await orchestrateSearch(params);
    expect(calls).toHaveLength(18);
    expect(saveRouteFares).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ price: 370, stops: 1, seenAt })]), 10);
    vi.doUnmock('@/lib/supabase/route-fares');
  });
});

describe('retries', () => {
  it('pays once for a date with no flights', async () => {
    const { calls } = await setup({ body: { error: "Google Flights hasn't returned any results." } });
    const { searchFlights } = await import('@/lib/serpapi/flight-search');
    await searchFlights('JFK', 'LHR', '2027-03-02');
    expect(calls.map((c) => c.url.searchParams.get('outbound_date'))).toEqual(['2027-03-02']);
  });

  it('does not retry a failed request', async () => {
    const { calls } = await setup({ status: 429, body: { error: 'out of searches' } });
    const { searchFlights } = await import('@/lib/serpapi/flight-search');
    await searchFlights('JFK', 'LHR', '2027-03-02');
    expect(calls).toHaveLength(1);
  });
});
