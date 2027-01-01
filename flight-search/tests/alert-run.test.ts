import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  alerts: [] as Record<string, unknown>[],
  claimCheck: vi.fn(),
  markAlerted: vi.fn(),
  orchestrateSearch: vi.fn(),
  send: vi.fn(),
}));

vi.mock('@/lib/supabase/alerts', () => ({
  getActiveAlerts: async () => mocks.alerts,
  claimCheck: mocks.claimCheck,
  markAlerted: mocks.markAlerted,
  recordSeenPrice: vi.fn(),
}));
vi.mock('@/lib/search/orchestrator', () => ({ orchestrateSearch: mocks.orchestrateSearch }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('resend', () => ({ Resend: class { emails = { send: mocks.send }; } }));

const alert = (id: string, extra = {}) => ({
  id, email: `${id}@example.com`, origin: 'JFK', origin_name: 'New York (JFK)', destination: 'LHR',
  max_price: 400, flexibility: 'anytime', trip_days: 7, check_count: 0, ...extra,
});
const found = (price: number, extra = {}) => ({
  origin: 'JFK', destination: 'LHR', destinationName: 'London', destinationCity: 'London', destinationCountry: 'United Kingdom',
  departureDate: '2027-03-02', price, airline: 'Test Air', duration: 'PT7H', stops: 0, avg12m: null, dataSource: 'serpapi', ...extra,
});

async function run() {
  const { GET } = await import('@/app/api/alerts/check/route');
  const res = await GET(new NextRequest('http://x/api/alerts/check', { headers: { authorization: 'Bearer s3cret' } }));
  const body = await res.json() as { lookups: number; results: { id: string; status: string }[] };
  return { lookups: body.lookups, status: Object.fromEntries(body.results.map((r) => [r.id, r.status])) };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('CRON_SECRET', 's3cret');
  vi.stubEnv('RESEND_API_KEY', 'test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.claimCheck.mockResolvedValue(true);
  mocks.orchestrateSearch.mockResolvedValue([found(350)]);
  mocks.send.mockResolvedValue({ data: { id: 'e' }, error: null });
});

describe('daily alert run', () => {
  it('emails a match with a pause link and records its price', async () => {
    mocks.alerts = [alert('a')];
    expect((await run()).status).toEqual({ a: 'alerted' });
    const email = mocks.send.mock.calls[0][0];
    expect(email).toMatchObject({ to: 'a@example.com', headers: { 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
    expect(email.html).toContain('/alerts/pause?id=a');
    expect(mocks.markAlerted).toHaveBeenCalledWith('a', 350);
  });

  it('does not count a refused email as sent', async () => {
    mocks.alerts = [alert('a')];
    mocks.send.mockResolvedValue({ data: null, error: { message: 'domain not verified' } });
    expect((await run()).status).toEqual({ a: 'error' });
    expect(mocks.markAlerted).not.toHaveBeenCalled();
  });

  it('keeps names from becoming HTML', async () => {
    mocks.alerts = [alert('a', { origin_name: '<img src=x>' })];
    await run();
    expect(mocks.send.mock.calls[0][0].html).not.toContain('<img');
  });

  it('stops at the daily search limit, starting with the alert that waited longest', async () => {
    mocks.alerts = Array.from({ length: 7 }, (_, i) =>
      alert(`a${i}`, { trip_days: i + 1, last_checked_at: `2026-12-${20 - i}T12:00:00Z` }));
    const { lookups, status } = await run();
    expect(lookups).toBe(15);
    expect(mocks.orchestrateSearch).toHaveBeenCalledTimes(5);
    expect(Object.keys(status).filter((id) => status[id].startsWith('deferred')).sort()).toEqual(['a0', 'a1']);
  });

  it('pays once for alerts that want the same trip', async () => {
    mocks.alerts = [alert('a'), alert('b')];
    const { lookups, status } = await run();
    expect(status).toEqual({ a: 'alerted', b: 'alerted' });
    expect(lookups).toBe(3);
    expect(mocks.orchestrateSearch).toHaveBeenCalledTimes(1);
  });

  it('spends nothing on past dates, or on alerts another run already checked', async () => {
    mocks.alerts = [alert('past', { flexibility: 'custom', custom_date_start: '2020-01-01', custom_date_end: '2020-01-05' }), alert('b')];
    mocks.claimCheck.mockResolvedValue(false);
    expect((await run()).lookups).toBe(0);
    expect(mocks.orchestrateSearch).not.toHaveBeenCalled();
  });
});
