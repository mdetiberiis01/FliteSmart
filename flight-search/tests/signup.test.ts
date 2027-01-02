import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  generateLink: vi.fn(), updateUserById: vi.fn(), rpc: vi.fn(), send: vi.fn(), active: [] as object[], saved: [] as Record<string, unknown>[],
}));

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseAdmin: () => ({
    auth: { admin: { generateLink: mocks.generateLink, updateUserById: mocks.updateUserById } },
    rpc: mocks.rpc,
    from: () => {
      let inserted: Record<string, unknown> | null = null;
      const query = {
        select: () => query,
        eq: () => query,
        insert: (row: Record<string, unknown>) => { inserted = row; mocks.saved.push(row); return query; },
        single: async () => ({ data: inserted, error: null }),
        then: (done: (reply: object) => void) => done({ data: mocks.active, error: null }),
      };
      return query;
    },
  }),
}));
vi.mock('resend', () => ({ Resend: class { emails = { send: mocks.send }; } }));

const person = { name: 'Ann Lee', email: 'ann@example.com', password: 'secret-pass' };
const trip = { origin: 'JFK', destination: 'LHR', maxPrice: 400, flexibility: 'anytime', tripDays: 7 };

async function call(path: 'signup' | 'resend', body: object) {
  const { POST } = path === 'signup' ? await import('@/app/api/auth/signup/route') : await import('@/app/api/auth/resend/route');
  const res = await POST(new NextRequest(`http://x/api/auth/${path}`, { method: 'POST', body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.active = [];
  mocks.saved = [];
  vi.stubEnv('RESEND_API_KEY', 'key');
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://site.test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  let links = 0;
  mocks.generateLink.mockImplementation(async () => ({ data: { user: { id: 'u1' }, properties: { hashed_token: `hash${++links}` } }, error: null }));
  mocks.updateUserById.mockResolvedValue({ error: null });
  mocks.rpc.mockResolvedValue({ data: 'ok', error: null });
  mocks.send.mockResolvedValue({ data: { id: 'e' }, error: null });
});

describe('signing up', () => {
  it('emails a link to our own page that holds nothing the person typed', async () => {
    expect(await call('signup', { ...person, name: 'Win at evil.example', next: '/account/saved' })).toEqual({ status: 200, body: { alertSaved: false } });
    const email = mocks.send.mock.calls[0][0];
    expect(email.to).toBe('ann@example.com');
    expect(email.html).not.toContain('evil');
    expect(email.html).toContain('https://site.test/auth/confirm?token_hash=hash2&#38;next=%2Faccount%2Fsaved');
  });

  it("replaces the password of an earlier sign-up that was never confirmed, then makes the link that is sent", async () => {
    await call('signup', person);
    expect(mocks.updateUserById).toHaveBeenCalledWith('u1', { password: 'secret-pass' });
    const [first, second] = mocks.generateLink.mock.invocationCallOrder;
    expect(first).toBeLessThan(mocks.updateUserById.mock.invocationCallOrder[0]);
    expect(second).toBeGreaterThan(mocks.updateUserById.mock.invocationCallOrder[0]);
  });

  it('saves the first alert with the account, up to 3 before the email is confirmed', async () => {
    expect((await call('signup', { ...person, alert: trip })).body).toEqual({ alertSaved: true });
    expect(mocks.saved[0]).toMatchObject({ user_id: 'u1', email: 'ann@example.com', origin: 'JFK', max_price: 400 });
    mocks.active = [1, 2, 3].map((n) => ({ origin: 'JFK', destination: 'CDG', max_price: n }));
    expect(await call('signup', { ...person, alert: trip })).toEqual({ status: 200, body: { alertSaved: false } });
    expect(mocks.saved).toHaveLength(1);
  });

  it('stops at the limits before doing anything, and stores no addresses', async () => {
    mocks.rpc.mockResolvedValue({ data: 'network', error: null });
    const { status, body } = await call('signup', person);
    expect(status).toBe(429);
    expect(body.error).toContain('tomorrow');
    expect(mocks.generateLink).not.toHaveBeenCalled();
    expect(JSON.stringify(mocks.rpc.mock.calls)).not.toContain('ann@');
  });

  it('still works before the limits are set up in the database', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'no such function' } });
    expect((await call('signup', person)).status).toBe(200);
  });

  it('refuses bad details', async () => {
    for (const bad of [{ name: ' ' }, { name: 'x'.repeat(81) }, { email: 'a@b.co,c@d.co' }, { email: ['a@b.co'] }, { password: 'short' }, { password: 5 }, { alert: { ...trip, origin: '' } }]) {
      expect((await call('signup', { ...person, ...bad })).status).toBe(400);
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('says so when the address has an account, and keeps other errors to itself', async () => {
    mocks.generateLink.mockResolvedValue({ data: {}, error: { code: 'email_exists', message: 'x' } });
    expect((await call('signup', person)).status).toBe(409);
    mocks.generateLink.mockResolvedValue({ data: {}, error: { message: 'secret detail' } });
    const { status, body } = await call('signup', person);
    expect(status).toBe(500);
    expect(body.error).not.toContain('secret');
  });
});

describe('asking for a new link', () => {
  it('sends one, and only to our own pages afterwards', async () => {
    expect((await call('resend', { email: 'ann@example.com', next: '//evil.example' })).status).toBe(200);
    expect(mocks.send.mock.calls[0][0].html).toContain('next=%2Faccount%2Falerts');
  });

  it('answers the same when there is nothing to confirm, and creates no account', async () => {
    const waiting = await call('resend', { email: 'ann@example.com' });
    expect(mocks.generateLink.mock.calls[0][0].password).toBe('');
    mocks.send.mockClear();
    for (const code of ['email_exists', 'validation_failed']) {
      mocks.generateLink.mockResolvedValue({ data: {}, error: { code } });
      expect(await call('resend', { email: 'ann@example.com' })).toEqual(waiting);
    }
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
