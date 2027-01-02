import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  rows: [] as { id: string; user_id: string }[],
  getActiveAlerts: vi.fn(),
  orchestrateSearch: vi.fn(),
  saveAlert: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser: mocks.getUser },
    from: () => {
      const filters: [string, string][] = [];
      const query = {
        update: () => query,
        eq: (column: string, value: string) => { filters.push([column, value]); return query; },
        select: async () => ({
          data: mocks.rows.filter((row) => filters.every(([c, v]) => row[c as 'id'] === v)),
          error: null,
        }),
      };
      return query;
    },
  }),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/alerts', () => ({ getActiveAlerts: mocks.getActiveAlerts, claimChecks: async (ids: string[]) => ids, recordChecked: vi.fn(), markAlerted: vi.fn(), getConfirmedEmail: async () => 'a@example.com', saveAlert: mocks.saveAlert, AlertLimitError: class extends Error {} }));
vi.mock('@/lib/search/orchestrator', () => ({ orchestrateSearch: mocks.orchestrateSearch, isMockMode: () => false }));
vi.mock('@/lib/resend/send-alert-email', () => ({ sendAlertEmail: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  mocks.rows = [{ id: 'alert-1', user_id: 'owner' }];
  mocks.getActiveAlerts.mockResolvedValue([]);
  mocks.orchestrateSearch.mockResolvedValue([]);
});

describe('diagnostic routes', () => {
  it('return 404 on a deployed build without calling a provider', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const debug = await import('@/app/api/debug/route');
    const providers = await import('@/app/api/providers/route');
    const mockMode = await import('@/app/api/mock-mode/route');
    const history = await import('@/app/api/price-history/route');
    const responses = [
      await history.GET(new NextRequest('http://x/api/price-history?origin=JFK&destination=LHR')),
      await debug.GET(new NextRequest('http://x/api/debug')),
      await providers.GET(),
      await mockMode.GET(),
      await mockMode.POST(new Request('http://x/api/mock-mode', { method: 'POST', body: '{"enabled":true}' })),
    ];
    expect(responses.map((r) => r.status)).toEqual([404, 404, 404, 404, 404]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/alerts', () => {
  const patch = async (token?: string) => {
    const { PATCH } = await import('@/app/api/alerts/route');
    return PATCH(new NextRequest('http://x/api/alerts', {
      method: 'PATCH',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ id: 'alert-1', origin: 'JFK', destination: 'LHR', maxPrice: 300 }),
    }));
  };

  it('rejects a request with no sign-in', async () => {
    expect((await patch()).status).toBe(401);
  });

  it('rejects a token Supabase does not accept', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error('bad token') });
    expect((await patch('forged')).status).toBe(401);
  });

  it("does not touch another person's alert", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'someone-else' } }, error: null });
    expect((await patch('valid')).status).toBe(404);
  });

  it('lets the owner edit', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'owner' } }, error: null });
    expect((await patch('valid')).status).toBe(200);
  });
});

describe('POST /api/alerts', () => {
  const post = async (token: string | undefined, body: object = {}) => {
    const { POST } = await import('@/app/api/alerts/route');
    return POST(new NextRequest('http://x/api/alerts', {
      method: 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ origin: 'JFK', destination: 'LHR', maxPrice: 300, tripDays: 7, ...body }),
    }));
  };
  const signedIn = { data: { user: { id: 'ann', email: 'ann@example.com' } }, error: null };

  it('needs a sign-in, whatever account the request names', async () => {
    expect((await post(undefined, { userId: 'ann', email: 'ann@example.com' })).status).toBe(401);
    expect(mocks.saveAlert).not.toHaveBeenCalled();
  });

  it("saves to the signed-in person's own account and address", async () => {
    mocks.getUser.mockResolvedValue(signedIn);
    expect((await post('valid', { userId: 'bob', email: 'bob@example.com' })).status).toBe(200);
    expect(mocks.saveAlert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'ann', email: 'ann@example.com' }), 10);
  });

  it('refuses an alert that could not be searched', async () => {
    mocks.getUser.mockResolvedValue(signedIn);
    for (const bad of [{ origin: 'x' }, { destination: '' }, { maxPrice: -1 }, { tripDays: 500 }]) {
      expect((await post('valid', bad)).status).toBe(400);
    }
  });
});

describe('GET /api/alerts/check', () => {
  const check = async (authorization?: string) => {
    const { GET } = await import('@/app/api/alerts/check/route');
    return GET(new NextRequest('http://x/api/alerts/check', { headers: authorization ? { authorization } : {} }));
  };

  it('is closed on a deployed build when no secret is set', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('CRON_SECRET', '');
    expect((await check()).status).toBe(401);
    expect(mocks.getActiveAlerts).not.toHaveBeenCalled();
  });

  it('accepts only the right secret', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret');
    expect((await check('Bearer wrong')).status).toBe(401);
    expect((await check('Bearer s3cret')).status).toBe(200);
  });

  it("searches the alert's own dates and trip length", async () => {
    vi.stubEnv('CRON_SECRET', 's3cret');
    mocks.getActiveAlerts.mockResolvedValue([{ id: 'a', user_id: 'ann', email: 'a@example.com', origin: 'JFK', destination: 'LHR', max_price: 300, flexibility: 'summer', trip_days: 10 }]);
    await check('Bearer s3cret');
    expect(mocks.orchestrateSearch.mock.calls[0][0]).toMatchObject({ flexibility: 'summer', tripDays: 10 });
    expect(mocks.orchestrateSearch.mock.calls[0][2]).toMatchObject({ alertDay: expect.any(Number) });
  });
});
