import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  alerts: [] as Record<string, unknown>[],
  claimChecks: vi.fn(),
  recordChecked: vi.fn(),
  emailOf: vi.fn(),
  markAlerted: vi.fn(),
  orchestrateSearch: vi.fn(),
  send: vi.fn(),
}));

vi.mock('@/lib/supabase/alerts', () => ({
  getActiveAlerts: async () => mocks.alerts,
  claimChecks: mocks.claimChecks,
  markAlerted: mocks.markAlerted,
  recordChecked: mocks.recordChecked,
  getConfirmedEmail: mocks.emailOf,
}));
vi.mock('@/lib/search/orchestrator', () => ({ orchestrateSearch: mocks.orchestrateSearch }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('resend', () => ({ Resend: class { emails = { send: mocks.send }; } }));

const alert = (id: string, extra = {}) => ({
  id, user_id: id, email: 'typed@example.com', last_checked_at: null, origin: 'JFK', origin_name: 'New York (JFK)', destination: 'LHR',
  max_price: 400, flexibility: 'anytime', trip_days: 7, check_count: 0, ...extra,
});
const found = (price: number, extra = {}) => ({
  origin: 'JFK', destination: 'LHR', destinationName: 'London', destinationCity: 'London', destinationCountry: 'United Kingdom',
  departureDate: '2027-03-02', price, airline: 'Test Air', duration: 'PT7H', stops: 0, avg12m: null, dataSource: 'serpapi', ...extra,
});

async function run() {
  const { GET } = await import('@/app/api/alerts/check/route');
  const res = await GET(new NextRequest('http://x/api/alerts/check', { headers: { authorization: 'Bearer s3cret' } }));
  const body = await res.json() as { lookups: number; problems: string[]; results: { id: string; status: string }[] };
  return { lookups: body.lookups, problems: body.problems, status: Object.fromEntries(body.results.map((r) => [r.id, r.status])) };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('CRON_SECRET', 's3cret');
  vi.stubEnv('RESEND_API_KEY', 'test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.claimChecks.mockImplementation(async (ids: string[]) => ids);
  mocks.recordChecked.mockResolvedValue(undefined);
  mocks.markAlerted.mockResolvedValue(undefined);
  mocks.emailOf.mockImplementation(async (user: string) => `${user}@example.com`);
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
    expect(mocks.recordChecked).toHaveBeenCalledWith(['a'], { price: 350, checkCount: 1 });
  });

  it('does not count a refused email as sent', async () => {
    mocks.alerts = [alert('a')];
    mocks.send.mockResolvedValue({ data: null, error: { message: 'domain not verified' } });
    expect((await run()).status).toEqual({ a: 'error' });
    expect(mocks.markAlerted).not.toHaveBeenCalled();
    // No checkCount: the same dates are looked at again tomorrow.
    expect(mocks.recordChecked).toHaveBeenCalledWith(['a'], { price: 350 });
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
    mocks.claimChecks.mockResolvedValue([]);
    expect((await run()).lookups).toBe(0);
    expect(mocks.orchestrateSearch).not.toHaveBeenCalled();
  });

  it('shares one search between people whose alerts have been checked a different number of times', async () => {
    mocks.alerts = [alert('old', { check_count: 7 }), alert('new', { max_price: 100 })];
    const { lookups, status } = await run();
    expect(lookups).toBe(3);
    expect(status).toEqual({ old: 'alerted', new: 'no trigger' });
    expect(mocks.orchestrateSearch.mock.calls[0][2]).toMatchObject({ alertDay: 7 });
    expect(mocks.recordChecked).toHaveBeenCalledWith(['old', 'new'], { price: 350, checkCount: 8 });
  });

  it('does not let new alerts jump ahead of ones that have waited longer', async () => {
    const waiting = Array.from({ length: 5 }, (_, i) => alert(`w${i}`, { trip_days: i + 1, last_checked_at: '2026-12-20T12:00:00Z' }));
    mocks.alerts = [alert('new', { trip_days: 9, created_at: '2026-12-21T12:00:00Z' }), ...waiting];
    expect((await run()).status.new).toBe('deferred (search limit)');
  });

  it('leaves alone alerts whose owner has not confirmed their email, at no cost', async () => {
    mocks.alerts = [...Array.from({ length: 6 }, (_, i) => alert(`u${i}`, { trip_days: i + 1 })), alert('ok', { trip_days: 9 })];
    mocks.emailOf.mockImplementation(async (user: string) => (user === 'ok' ? 'ok@example.com' : null));
    const { lookups, status } = await run();
    expect(lookups).toBe(3);
    expect(status).toMatchObject({ u0: 'skipped (email not confirmed)', ok: 'alerted' });
    expect(mocks.send.mock.calls.map(([email]) => email.to)).toEqual(['ok@example.com']);
  });

  it('checks no more than 10 alerts for one person', async () => {
    mocks.alerts = Array.from({ length: 12 }, (_, i) => alert(`a${i}`, { user_id: 'ann', max_price: 100 + i }));
    const { status } = await run();
    expect(Object.values(status).filter((s) => s === 'skipped (too many alerts)')).toHaveLength(2);
  });

  describe('when no prices come back', () => {
    const fail = async (_p: unknown, _b: unknown, { onCoverage }: { onCoverage: (c: object) => void }) => {
      onCoverage({ checked: 0, planned: 3 });
      return [];
    };

    it('tries once more, then tells the owner and does not say it was checked', async () => {
      vi.stubEnv('ALERTS_OWNER_EMAIL', 'owner@example.com');
      mocks.alerts = [alert('a')];
      mocks.orchestrateSearch.mockImplementation(fail);
      const { status } = await run();
      expect(mocks.orchestrateSearch).toHaveBeenCalledTimes(2);
      expect(status).toEqual({ a: 'failed (no prices)' });
      expect(mocks.recordChecked).not.toHaveBeenCalled();
      expect(mocks.send).toHaveBeenCalledTimes(1);
      const email = mocks.send.mock.calls[0][0];
      expect(email.to).toBe('owner@example.com');
      expect(email.html).toContain('No prices came back for JFK to LHR.');
      expect(email.html).not.toContain('a@example.com');
    });

    it('says nothing when the second try works', async () => {
      mocks.alerts = [alert('a')];
      mocks.orchestrateSearch.mockImplementationOnce(fail);
      const { status, problems } = await run();
      expect(status).toEqual({ a: 'alerted' });
      expect(problems).toEqual([]);
    });
  });
});
