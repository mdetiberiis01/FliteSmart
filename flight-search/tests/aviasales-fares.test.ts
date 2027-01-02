import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const epoch = (time: string) => Date.parse(`${time}:00Z`) / 1000;
const day = (date: string, add: number) => new Date(Date.parse(date) + add * 86_400_000).toISOString().slice(0, 10);

/** An offer in the form Aviasales sends it: 19:25 out through Keflavik, back a week later through Lisbon. */
function offer(date: string, { price = 300, seen = '31122026', to = 'LHR', oneWay = false, ...extra } = {}) {
  const back = day(date, 7);
  const ticket = `TP${epoch(`${date}T19:25`)}${epoch(`${day(date, 1)}T10:50`)}000625JFKKEF${to}`
    + (oneWay ? '' : `${epoch(`${back}T08:15`)}${epoch(`${back}T20:05`)}001010${to}LISJFK`)
    + `_${'0f'.repeat(16)}_47762`;
  return {
    origin_airport: 'JFK', destination_airport: to, price, airline: 'FI', transfers: 1, return_transfers: 1,
    departure_at: `${date}T19:25:00-05:00`, return_at: oneWay ? undefined : `${back}T08:15:00Z`,
    link: `/search/x?t=${ticket}&search_date=${seen}`, ...extra,
  };
}

const google = {
  best_flights: [{ price: 400, total_duration: 480, flights: [{ airline: 'Test Air', flight_number: 'TA 1', departure_airport: { time: '2027-03-02 09:00' }, arrival_airport: { time: '2027-03-02 17:00' } }] }],
  price_insights: { price_history: [[1691013600, 900]] },
  search_metadata: { created_at: '2026-12-31 12:00:00 UTC' },
};

const getSavedFares = vi.fn(async (): Promise<object[]> => []);
const saveRouteFares = vi.fn();
const updatePriceSummary = vi.fn();
const savePriceSnapshots = vi.fn();
let paid: string[];
let free: URL[];

function serve(offers: ReturnType<typeof offer>[] | 'down', googleReply: object = google) {
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.host === 'serpapi.com') {
      paid.push(url.searchParams.get('outbound_date')!);
      return Response.json(googleReply);
    }
    free.push(url);
    if (offers === 'down') return new Response('no', { status: 500 });
    const month = url.searchParams.get('departure_at')!;
    const data = Object.fromEntries(offers.filter((o) => o.departure_at.startsWith(month)).map((o, i) => [i, o]));
    return Response.json({ success: true, data });
  }));
}

beforeEach(() => {
  paid = [];
  free = [];
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00Z'), toFake: ['Date'] });
  for (const key of ['TEQUILA_API_KEY', 'AMADEUS_CLIENT_ID', 'AMADEUS_CLIENT_SECRET']) vi.stubEnv(key, '');
  vi.stubEnv('SERPAPI_KEY', 'key');
  vi.stubEnv('AVIASALES_TOKEN', 'token');
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
  vi.doMock('@/lib/supabase/price-cache', () => ({ savePriceSnapshots, updatePriceSummary }));
  vi.doMock('@/lib/supabase/route-fares', () => ({ saveRouteFares, getSavedFares }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.doUnmock('@/lib/supabase/route-fares');
});

describe('findAviasalesFares', () => {
  async function find(offers: ReturnType<typeof offer>[], tripDays: number | undefined = 7) {
    serve(offers);
    const { findAviasalesFares } = await import('@/lib/aviasales/flight-search');
    return findAviasalesFares('JFK', 'LHR', '2027-02', tripDays);
  }

  it('reads both flights from the ticket, without guessing who flies back', async () => {
    const [fare] = await find([offer('2027-02-01')]);
    expect(fare).toMatchObject({
      price: 300, airline: 'Icelandair', stops: 1, layovers: ['KEF'], duration: 'PT10H25M',
      departureDate: '2027-02-01', departureTime: '19:25', arrivalTime: '10:50', arrivalDayOffset: 1, returnDate: '2027-02-08',
      returnLeg: { airline: '', layovers: ['LIS'], departureTime: '08:15', arrivalTime: '20:05', duration: 'PT16H50M' },
    });
    expect(Object.fromEntries(free[0].searchParams)).toMatchObject({ currency: 'usd', min_trip_duration: '7', max_trip_duration: '7' });
    expect(free[0].href).not.toContain('token');
  });

  it('keeps prices found today or yesterday only', async () => {
    const fares = await find([
      offer('2027-02-01'), offer('2027-02-02', { seen: '30122026' }), offer('2027-02-03', { seen: '29122026' }), offer('2027-02-04', { seen: '' }),
    ]);
    expect(fares.map((f) => f.departureDate)).toEqual(['2027-02-01', '2027-02-02']);
  });

  it('drops other airports, other trip lengths and tickets it cannot read', async () => {
    expect(await find([offer('2027-02-01', { to: 'LGW' }), { ...offer('2027-02-02'), link: '/search/x?search_date=31122026' }])).toEqual([]);
    expect(await find([offer('2027-02-01')], 8)).toEqual([]);
  });
});

describe('searching with both sites', () => {
  const february = { origin: 'JFK', destination: 'LHR', flexibility: 'custom' as const, customDateStart: '2027-02-01', customDateEnd: '2027-02-28' };
  async function search(params = {}, options = {}) {
    const { orchestrateSearch } = await import('@/lib/search/orchestrator');
    return orchestrateSearch({ ...february, ...params }, undefined, options);
  }

  it('pays only for dates Aviasales has no price for', async () => {
    serve([offer('2027-02-09'), offer('2027-02-11', { price: 280 }), offer('2027-02-16')]);
    const onCoverage = vi.fn();
    const [best] = await search({}, { onCoverage });
    expect(paid).toEqual(['2027-02-02', '2027-02-23']);
    expect(free).toHaveLength(1);
    expect(onCoverage).toHaveBeenCalledWith({ checked: 4, planned: 4 });
    expect(best).toMatchObject({ price: 280, departureDate: '2027-02-11', dataSource: 'aviasales' });
  });

  it('never compares an Aviasales price with Google price history', async () => {
    serve([offer('2027-02-09')]);
    const [best] = await search();
    expect(best).toMatchObject({ price: 300, dealRating: 'unknown', historicalLow: null, priceHistory: [] });
    expect(updatePriceSummary).toHaveBeenCalledWith('JFK', 'LHR', expect.anything(), 400);
    expect(savePriceSnapshots).toHaveBeenCalledWith('JFK', 'LHR', [{ month: '2026-12', price: 400 }], 'user_search');
    expect(saveRouteFares.mock.calls[0][0].every((f: { price: number }) => f.price === 400)).toBe(true);
  });

  it('shows the Google price when it is lower', async () => {
    serve([offer('2027-02-09', { price: 500 })]);
    expect((await search())[0]).toMatchObject({ price: 400, dataSource: 'serpapi' });
  });

  it('still asks Google about dates where Aviasales is over budget', async () => {
    serve([offer('2027-02-09', { price: 500 }), offer('2027-02-16', { price: 390 })]);
    const results = await search({ maxBudget: 450 });
    expect(paid).toEqual(['2027-02-02', '2027-02-09', '2027-02-23']);
    expect(results[0].price).toBe(390);
    serve([offer('2027-02-09', { price: 500 })]);
    expect((await search({ maxBudget: 450 }))[0]).toMatchObject({ price: 400, dataSource: 'serpapi' });
  });

  it('stays inside the dates chosen', async () => {
    serve([offer('2027-02-09'), offer('2027-02-20', { price: 100 })]);
    const [best] = await search({ customDateStart: '2027-02-09', customDateEnd: '2027-02-09' });
    expect(best.price).toBe(300);
    expect(paid).toEqual([]);
  });

  it('looks up exactly the one date chosen for a one-way trip', async () => {
    serve([]);
    await search({ tripType: 'oneway', customDateStart: '2027-02-11', customDateEnd: '2027-02-11' });
    expect(paid).toEqual(['2027-02-11']);
  });

  it('never moves to another day when a date has no flights', async () => {
    serve([], {});
    expect(await search({ tripType: 'oneway', customDateStart: '2027-02-11', customDateEnd: '2027-02-11' })).toEqual([]);
    expect(paid).toEqual(['2027-02-11']);
    paid = [];
    await search({ customDateStart: '2027-02-09', customDateEnd: '2027-02-10' });
    expect(paid).toEqual(['2027-02-09']);
  });

  it('uses Google alone for alerts and other cabins, and when Aviasales is down', async () => {
    serve([offer('2027-02-09')]);
    await search({}, { alertDay: 0 });
    await search({ cabinClass: 'business' });
    expect(free).toEqual([]);
    paid = [];
    serve('down');
    expect((await search())[0].dataSource).toBe('serpapi');
    expect(paid).toHaveLength(4);
  });
});

it('prices homepage cards from Aviasales, then saved fares, and never pays for one', async () => {
  serve([offer('2027-02-20')]);
  const saved = (destination: string, extra = {}) => ({
    origin: 'JFK', destination, departureDate: '2027-02-03', returnDate: '2027-02-10', price: 410, observedAt: '2026-12-29T12:00:00Z', ...extra,
  });
  getSavedFares.mockResolvedValueOnce([
    saved('LHR', { price: 90 }), saved('CDG'), saved('BCN', { observedAt: '2026-12-10T12:00:00Z' }), saved('NRT', { returnDate: '2027-02-20' }),
  ]);
  const { GET } = await import('@/app/api/trending-flights/route');
  const { NextRequest } = await import('next/server');
  const { destinations } = await (await GET(new NextRequest('http://x/api/trending-flights?origin=JFK'))).json();
  expect(destinations.map((d: { city: string; price: number }) => [d.city, d.price])).toEqual([['London', 300], ['Paris', 410]]);
  expect(destinations[0]).toMatchObject({ departureDate: '2027-02-20', aviasalesTicket: expect.stringContaining('JFKKEFLHR') });
  expect(paid).toEqual([]);
});

describe('homepage cards before an airport is chosen', () => {
  async function open(headers: Record<string, string> = {}) {
    const { GET } = await import('@/app/api/trending-flights/route');
    const { NextRequest } = await import('next/server');
    return (await GET(new NextRequest('http://x/api/trending-flights', { headers }))).json();
  }
  const california = { 'x-vercel-ip-latitude': '37.87', 'x-vercel-ip-longitude': '-122.27' };

  it('shows free fares with their dates and never pays for one', async () => {
    serve(['LHR', 'CDG', 'BCN', 'NRT'].map((to) => offer('2027-02-20', { to })));
    const { originName, destinations } = await open();
    expect(originName).toBe('New York');
    expect(destinations.map((d: { city: string }) => d.city)).toEqual(['Tokyo', 'Paris', 'Barcelona', 'London']);
    expect(destinations[0]).toMatchObject({ origin: 'JFK', price: 300, departureDate: '2027-02-20', returnDate: '2027-02-27' });
    expect(paid).toEqual([]);
  });

  it('starts from the nearest big airport, and falls back to New York when it has too few fares', async () => {
    serve(['LHR', 'CDG', 'BCN'].map((to) => offer('2027-02-20', { to })));
    const { originName, destinations } = await open(california);
    expect(free[0].searchParams.get('origin')).toBe('SFO');
    expect(originName).toBe('New York');
    expect(destinations).toHaveLength(3);
    expect(paid).toEqual([]);
  });

  it('pays for nothing when there are no free fares', async () => {
    serve('down');
    expect((await open()).destinations).toEqual([]);
    expect(paid).toEqual([]);
  });
});
