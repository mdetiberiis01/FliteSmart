import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const itinerary = (over: object = {}) => ({
  price: 400, total_duration: 485, departure_token: 'tok',
  flights: [{ airline: 'Test Air', flight_number: 'TA 1', departure_airport: { time: '2027-03-02 21:05' }, arrival_airport: { time: '2027-03-03 09:10' } }],
  ...over,
});
type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let calls: URL[];
function serve(handler: Handler) {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    calls.push(url);
    return handler(url, init);
  }));
}
const post = (body: unknown) =>
  new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body) }) as never;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00Z'), toFake: ['Date'] });
  for (const key of ['TEQUILA_API_KEY', 'AMADEUS_CLIENT_ID', 'AMADEUS_CLIENT_SECRET', 'AVIASALES_TOKEN']) vi.stubEnv(key, '');
  vi.stubEnv('SERPAPI_KEY', 'test-key');
  for (const level of ['log', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
  vi.doMock('@/lib/supabase/price-cache', () => ({ savePriceSnapshots: vi.fn(), updatePriceSummary: vi.fn() }));
});
afterEach(() => vi.useRealTimers());

describe('return flights', () => {
  it('are never invented from the outbound flight', async () => {
    serve(() => json({ best_flights: [itinerary()] }));
    const { searchFlights } = await import('@/lib/serpapi/flight-search');
    const { flights } = await searchFlights('JFK', 'LHR', '2027-03-02', '2027-03-09');
    expect(flights[0].returnLeg).toBeUndefined();
    expect(flights[0]).toMatchObject({
      departureToken: 'tok', departureHour: 21, departureTime: '21:05', arrivalTime: '09:10', arrivalDayOffset: 1,
    });
  });

  it('keep every flight number, or none if one is missing', async () => {
    const leg = (flight_number: string, from: string, to: string, time: string) =>
      ({ airline: 'Icelandair', flight_number, departure_airport: { id: from, time }, arrival_airport: { id: to, time } });
    const first = leg('FI 614', 'JFK', 'KEF', '2027-03-02 19:25');
    serve(() => json({ best_flights: [
      itinerary({ flights: [first, leg('FI 450', 'KEF', 'LHR', '2027-03-03 07:35')] }),
      itinerary({ price: 900, flights: [first, leg('', 'KEF', 'LHR', '2027-03-03 07:35')] }),
    ] }));
    const { searchFlights } = await import('@/lib/serpapi/flight-search');
    const { flights } = await searchFlights('JFK', 'LHR', '2027-03-02', '2027-03-09');
    expect(flights[0].segments).toEqual([
      { from: 'JFK', to: 'KEF', date: '2027-03-02', airline: 'FI', number: '614' },
      { from: 'KEF', to: 'LHR', date: '2027-03-03', airline: 'FI', number: '450' },
    ]);
    expect(flights[1].segments).toBeUndefined();
  });

  it('report the return date that was priced when a nearby date is used', async () => {
    serve((url) => json(url.searchParams.get('outbound_date') === '2027-03-04' ? { best_flights: [itinerary()] } : {}));
    const { searchFlights } = await import('@/lib/serpapi/flight-search');
    const { flights } = await searchFlights('JFK', 'LHR', '2027-03-02', '2027-03-09');
    expect(flights[0].returnDate).toBe('2027-03-11');
  });

  const flight = { origin: 'JFK', destination: 'LHR', departureDate: '2027-03-02', returnDate: '2027-03-09', departureToken: 'tok==' };

  it('are looked up on request with one search, choosing the cheapest', async () => {
    const back = (price: number, time: string) => itinerary({
      price, flights: [{ airline: 'Back Air', flight_number: 'BA 2', departure_airport: { time: `2027-03-09 ${time}` }, arrival_airport: { time: '2027-03-09 20:00' } }],
    });
    serve(() => json({ best_flights: [back(520, '11:00')], other_flights: [back(410, '16:45')] }));
    const { POST } = await import('@/app/api/search/return/route');
    const body = await (await POST(post(flight))).json();
    expect(body).toMatchObject({ price: 410, returnLeg: { airlineCode: 'BA', departureTime: '16:45', arrivalDayOffset: 0 } });
    expect(calls).toHaveLength(1);
    expect(calls[0].searchParams.get('departure_token')).toBe('tok==');
  });

  it('spend nothing on a malformed request', async () => {
    serve(() => json({}));
    const { POST } = await import('@/app/api/search/return/route');
    for (const bad of [{ departureToken: '' }, { origin: 'New York' }, { returnDate: undefined }, { cabinClass: 'x' }]) {
      expect((await POST(post({ ...flight, ...bad }))).status).toBe(400);
    }
    expect(calls).toHaveLength(0);
  });

  it('come from Kiwi when it lists them, including connections', async () => {
    vi.stubEnv('TEQUILA_API_KEY', 'k');
    serve(() => json({ data: [{
      price: 300, local_departure: '2027-03-02T09:00:00.000Z', local_arrival: '2027-03-02T21:00:00.000Z', duration: { departure: 25200, return: 36000 },
      route: [
        { flyTo: 'LHR', airline: 'BA', return: 0, local_departure: '2027-03-02T09:00:00.000Z', local_arrival: '2027-03-02T21:00:00.000Z' },
        { flyTo: 'CDG', airline: 'AF', return: 1, local_departure: '2027-03-09T07:30:00.000Z', local_arrival: '2027-03-09T09:45:00.000Z' },
        { flyTo: 'JFK', airline: 'AF', return: 1, local_departure: '2027-03-09T12:00:00.000Z', local_arrival: '2027-03-09T14:15:00.000Z' },
      ],
    }] }));
    const { searchFlightsTequila } = await import('@/lib/tequila/flight-search');
    const { flights: [f] } = await searchFlightsTequila('JFK', 'LHR', '2027-03-02', '2027-03-09');
    expect(f).toMatchObject({ stops: 0, returnLeg: { stops: 1, layovers: ['CDG'], departureTime: '07:30', arrivalTime: '14:15', duration: 'PT10H' } });
  });
});

describe('when a provider fails', () => {
  const search = { origin: 'JFK', destination: 'LHR', flexibility: 'anytime' };
  async function stream(body: object = search) {
    const { POST } = await import('@/app/api/search/stream/route');
    const text = await (await POST(post(body))).text();
    return text.trim().split('\n\n').map((e) => JSON.parse(e.slice(6)));
  }

  it('says fares are unavailable instead of "no flights"', async () => {
    serve(() => json({ error: 'out of searches' }, 429));
    expect(await stream()).toEqual([{ error: expect.stringContaining("can't get live fares") }]);
  });

  it('still ends normally when there really are no flights', async () => {
    serve(() => json({ error: "Google Flights hasn't returned any results." }));
    expect(await stream()).toEqual([{ done: true }]);
  });

  it('keeps the dates that worked and marks the search incomplete', async () => {
    serve((url) => url.searchParams.get('outbound_date')! < '2027-06' ? json({ best_flights: [itinerary()] }) : json({}, 429));
    const events = await stream();
    expect(events.at(-1)).toEqual({ done: true, incomplete: true });
    expect(events.length).toBeGreaterThan(1);
  });

  it('leaves out fares above the budget', async () => {
    serve(() => json({ best_flights: [itinerary()] }));
    expect(await stream({ ...search, maxBudget: 300 })).toEqual([{ done: true }]);
  });

  it('tries a SerpApi server error once more, and falls back to Amadeus', async () => {
    vi.stubEnv('AMADEUS_CLIENT_ID', 'a');
    vi.stubEnv('AMADEUS_CLIENT_SECRET', 'b');
    const at = (d: string) => ({ at: d, iataCode: 'XXX' });
    serve((url) => {
      if (url.host === 'serpapi.com') return json({}, 503);
      if (url.pathname.includes('token')) return json({ access_token: 't', expires_in: 1800 });
      return json({ data: [{ price: { total: '350' }, validatingAirlineCodes: ['VS'], itineraries: [
        { duration: 'PT7H', segments: [{ departure: at('2027-03-02T09:00:00'), arrival: at('2027-03-02T21:00:00') }] },
        { duration: 'PT8H', segments: [{ departure: at('2027-03-09T10:20:00'), arrival: at('2027-03-09T13:20:00') }] },
      ] }] });
    });
    const events = await stream({ ...search, cabinClass: 'business' });
    expect(events[0].results[0]).toMatchObject({ dataSource: 'amadeus', returnLeg: { departureTime: '10:20', duration: 'PT8H' } });
    expect(events.at(-1)).toEqual({ done: true });
    expect(calls.filter((u) => u.host === 'serpapi.com')).toHaveLength(36);
    expect(calls.find((u) => u.pathname.includes('offers'))!.searchParams.get('travelClass')).toBe('BUSINESS');
  });

  it('stops asking a provider that keeps failing, until the pause ends', async () => {
    serve(() => json({}, 500));
    const { providerFetch } = await import('@/lib/search/provider-fetch');
    const ask = () => providerFetch('tequila', 'https://api.tequila.kiwi.com/').catch(() => {});
    for (let i = 0; i < 5; i++) await ask();
    expect(calls).toHaveLength(3);
    vi.setSystemTime(Date.now() + 3 * 60 * 1000);
    await ask();
    expect(calls).toHaveLength(4);
  });

  it('returns what it has when some lookups hang', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00Z'), toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    serve((url) => url.searchParams.get('outbound_date')! < '2027-06' ? json({ best_flights: [itinerary()] }) : new Promise(() => {}));
    const { orchestrateSearch } = await import('@/lib/search/orchestrator');
    const onCoverage = vi.fn();
    const pending = orchestrateSearch({ ...search, flexibility: 'anytime' }, undefined, undefined, { onCoverage });
    await vi.advanceTimersByTimeAsync(50_000);
    expect((await pending).length).toBeGreaterThan(0);
    expect(onCoverage.mock.calls[0][0].checked).toBeLessThan(18);
  });
});

it('reads price history dates in seconds', async () => {
  serve(() => json({ best_flights: [itinerary()], price_insights: { price_history: [[1691013600, 575]] } }));
  const { searchFlights } = await import('@/lib/serpapi/flight-search');
  expect((await searchFlights('JFK', 'LHR', '2027-03-02')).pricePoints).toEqual([{ month: '2023-08', price: 575 }]);
});
