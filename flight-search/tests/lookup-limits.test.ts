import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { billingMonthStart } from '@/lib/search/lookup-limits';
import { networkOf } from '@/lib/utils/visitor-network';

type Args = Record<string, string | number | boolean>;
interface Row { id: number; key: string; kind: string; person: string; network: string; charged: boolean; reusable: boolean }

let rows: Row[];
let paid: URL[];
let plan: { total_searches_left?: number; plan_renewal_date?: string };
let databaseDown: boolean;
let answer: () => Response;
const NOW = '2027-01-10T18:00:00Z';

/** Follows claim_paid_lookup and settle_paid_lookup in migration 0004, which was tested in Postgres itself. */
function rpc(name: string, a: Args) {
  const run = () => {
    if (databaseDown) return { data: null, error: { message: 'down' } };
    if (name === 'settle_paid_lookup') {
      Object.assign(rows.find((r) => r.id === a.p_id)!, { charged: a.p_charged, reusable: a.p_reusable });
      return { data: null, error: null };
    }
    const count = (match: (r: Row) => boolean) => rows.filter((r) => r.charged && match(r)).length;
    const reply = (outcome: string, id: number | null = null) => ({ data: [{ outcome, id }], error: null });
    if (!a.p_force) {
      if (rows.some((r) => r.key === a.p_key && r.reusable)) return reply('saved');
      if (count(() => true) >= Number(a.p_site_limit)) return reply('site');
      if (count((r) => r.kind === a.p_kind && r.person === a.p_person) >= Number(a.p_person_limit)) return reply('person');
      if (count((r) => r.kind === a.p_kind && r.network === a.p_network) >= Number(a.p_network_limit)) return reply('network');
    }
    rows.push({ id: rows.length + 1, key: a.p_key as string, kind: a.p_kind as string, person: a.p_person as string, network: a.p_network as string, charged: true, reusable: Boolean(a.p_force) });
    return reply('counted', rows.length);
  };
  return { abortSignal: async () => run() };
}

const flight = (createdAt = '2027-01-10 18:00:00 UTC') => new Response(JSON.stringify({
  search_metadata: { created_at: createdAt },
  best_flights: [{ price: 400, total_duration: 480, flights: [{ airline: 'Test Air', flight_number: 'TA 1', departure_airport: { time: '2027-03-02 09:00' }, arrival_airport: { time: '2027-03-02 17:00' } }] }],
}));

beforeEach(() => {
  rows = [];
  paid = [];
  plan = { total_searches_left: 900, plan_renewal_date: '2027-02-03' };
  databaseDown = false;
  answer = () => flight();
  vi.resetModules();
  vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });
  for (const key of ['TEQUILA_API_KEY', 'AMADEUS_CLIENT_ID', 'AMADEUS_CLIENT_SECRET', 'AVIASALES_TOKEN']) vi.stubEnv(key, '');
  vi.stubEnv('SERPAPI_KEY', 'test-key');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service');
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
  vi.doMock('@/lib/supabase/client', () => ({ getSupabaseAdmin: () => ({ rpc }) }));
  vi.doMock('@/lib/supabase/request-auth', () => ({
    getRequestUser: async (req: Request) => (req.headers.get('authorization') ? { user: { id: req.headers.get('authorization') } } : null),
  }));
  vi.doMock('@/lib/supabase/price-cache', () => ({ savePriceSnapshots: vi.fn(), updatePriceSummary: vi.fn() }));
  vi.doMock('@/lib/supabase/route-fares', () => ({ saveRouteFares: vi.fn() }));
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.pathname === '/account.json') return new Response(JSON.stringify(plan));
    paid.push(url);
    return answer();
  }));
});
afterEach(() => {
  vi.useRealTimers();
  for (const path of ['client', 'request-auth', 'price-cache', 'route-fares']) vi.doUnmock(`@/lib/supabase/${path}`);
});

async function search(body: object = {}, headers: Record<string, string> = {}) {
  const { POST } = await import('@/app/api/search/stream/route');
  const response = await POST(new NextRequest('http://localhost/api/search/stream', {
    method: 'POST',
    headers: { 'x-real-ip': '203.0.113.7', ...headers },
    body: JSON.stringify({ origin: 'JFK', destination: 'LHR', flexibility: 'anytime', ...body }),
  }));
  const events = (await response.text()).trim().split('\n\n').map((e) => JSON.parse(e.slice(6)));
  return { end: events.at(-1), found: events.flatMap((e) => e.results ?? []).length, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

describe('search limits', () => {
  it('give a visitor 40 paid lookups a day, then say when full search is back', async () => {
    const first = await search({ destination: 'anywhere' });
    expect(first.end).toEqual({ done: true });
    const second = await search({ destination: 'CDG' }, { cookie: first.cookie! });
    expect(second.cookie).toBeUndefined();
    expect(second.end).toEqual({ done: true, limit: { scope: 'person', signedIn: false, resetsAt: '2027-01-11T00:00:00.000Z' } });
    expect(second.found).toBe(4);
    expect(paid).toHaveLength(40);
  });

  it('give 80 to people who are signed in', async () => {
    const auth = { authorization: 'Bearer ann' };
    for (const origin of ['JFK', 'LAX', 'BOS']) await search({ origin, destination: 'anywhere' }, auth);
    expect(paid).toHaveLength(80);
  });

  it('stop someone who clears their cookies at three times the limit', async () => {
    for (const origin of ['JFK', 'LAX', 'BOS', 'MIA']) await search({ origin, destination: 'anywhere' });
    expect(paid).toHaveLength(120);
    expect((await search({ destination: 'CDG' })).end.limit.scope).toBe('network');
  });

  it('still answer from saved replies, which are not counted', async () => {
    const { cookie } = await search();
    expect(rows).toHaveLength(18);
    answer = () => flight('2027-01-10 17:00:00 UTC');
    plan.total_searches_left = 250;
    vi.setSystemTime(new Date('2027-01-10T18:02:00Z'));
    expect((await search({}, { cookie: cookie! })).end).toEqual({ done: true });
    expect(rows).toHaveLength(18);
    expect((await search({ destination: 'CDG' })).end.limit).toMatchObject({ scope: 'site', resetsAt: '2027-02-03T00:00:00.000Z' });
  });

  it('count a saved reply that had been cleared and was paid for again', async () => {
    const day = { flexibility: 'custom', customDateStart: '2027-03-02', customDateEnd: '2027-03-02' };
    await search(day);
    await search(day);
    expect(rows).toHaveLength(2);
  });

  it('hold when the same search is sent many times at once', async () => {
    const day = { flexibility: 'custom', customDateStart: '2027-03-02', customDateEnd: '2027-03-02' };
    await Promise.all(Array.from({ length: 200 }, () => search(day)));
    expect(paid).toHaveLength(120);
  });

  it('do not save a reply that could not be read', async () => {
    answer = () => new Response('not json');
    await search();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => r.reusable)).toBe(false);
  });

  it('search as a visitor when the sign-in check hangs', async () => {
    vi.doMock('@/lib/supabase/request-auth', () => ({ getRequestUser: () => new Promise(() => {}) }));
    expect((await search({}, { authorization: 'Bearer ann' })).end).toEqual({ done: true });
  });

  it('do not count errors, and let the lookup be tried again', async () => {
    answer = () => new Response('{}', { status: 429 });
    await search();
    expect(rows.every((r) => !r.charged && !r.reusable)).toBe(true);
  });

  it('start no more lookups once the visitor has left', async () => {
    const visitor = new AbortController();
    answer = () => { visitor.abort(); return flight(); };
    const { limitsFor } = await import('@/lib/search/lookup-limits');
    const { searchFlights } = await import('@/lib/serpapi/flight-search');
    const limits = await limitsFor(new NextRequest('http://localhost/'), visitor.signal);
    await limits.run(async () => {
      expect((await searchFlights('JFK', 'LHR', '2027-03-02')).flights).toHaveLength(1);
      expect((await searchFlights('JFK', 'LHR', '2027-03-09')).failed).toBe(true);
    });
    expect(paid).toHaveLength(1);
    expect(rows).toMatchObject([{ charged: true, reusable: true }]);
  });

  it('notice when a search page is closed', async () => {
    vi.stubEnv('AVIASALES_TOKEN', 'token');
    const reply = fetch;
    let closePage = () => {};
    // The visitor leaves while Aviasales, which is free and asked first, is still answering.
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      if (!input.includes('travelpayouts')) return reply(input);
      closePage();
      return Response.json({ success: true, data: {} });
    }));
    const { POST } = await import('@/app/api/search/stream/route');
    const ended = (await import('next/server')).after as unknown as ReturnType<typeof vi.fn>;
    const page = new AbortController();
    closePage = () => page.abort();
    const { body } = await POST(new NextRequest('http://localhost/api/search/stream', {
      method: 'POST', signal: page.signal, body: JSON.stringify({ origin: 'JFK', destination: 'LHR', flexibility: 'anytime' }),
    }));
    await ended.mock.calls.at(-1)![0];
    expect(paid).toHaveLength(0);
    await body?.cancel().catch(() => {});
  });

  it('leave searches working when the database is down', async () => {
    databaseDown = true;
    expect((await search()).end).toEqual({ done: true });
  });

  it('never stop price alerts', async () => {
    plan.total_searches_left = 100;
    const { orchestrateSearch } = await import('@/lib/search/orchestrator');
    await orchestrateSearch({ origin: 'JFK', destination: 'LHR', flexibility: 'anytime' }, undefined, { alertDay: 0 });
    expect(paid).toHaveLength(3);
    expect(rows).toHaveLength(0);
  });

  it('cover return flights', async () => {
    plan.total_searches_left = 1;
    vi.setSystemTime(new Date('2027-01-10T18:02:00Z'));
    const { POST } = await import('@/app/api/search/return/route');
    const response = await POST(new NextRequest('http://localhost/api/search/return', { method: 'POST', body: JSON.stringify({
      origin: 'JFK', destination: 'LHR', departureDate: '2027-03-02', returnDate: '2027-03-09', departureToken: 'tok',
    }) }));
    expect(response.status).toBe(429);
  });
});

it('finds when the billing month began', () => {
  expect(billingMonthStart('2027-02-03')).toBe('2027-01-03T00:00:00.000Z');
  expect(billingMonthStart('2027-01-15')).toBe('2026-12-15T00:00:00.000Z');
  expect(billingMonthStart('2027-03-31')).toBe('2027-02-28T00:00:00.000Z');
});

it('treats one IPv6 connection as one network', () => {
  expect(networkOf('2001:db8:1:2:aaaa::1')).toBe(networkOf('2001:0db8:1:2:bbbb:cccc:dddd:1'));
  expect(networkOf('2001:db8:1:3::1')).not.toBe(networkOf('2001:db8:1:2::1'));
  expect(networkOf('::ffff:203.0.113.7')).toBe('203.0.113.7');
});
