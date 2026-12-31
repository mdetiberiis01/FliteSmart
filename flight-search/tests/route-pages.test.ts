import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { AIRPORT_INFO } from '@/lib/geo/airport-lookup';
import { distanceMiles, parseRouteSlug, routeForAirports } from '@/lib/routes/cities';
import { cheapestByMonth, RouteFare, summarizeCityRoutes } from '@/lib/routes/summarize';
import { isCrawler } from '@/lib/crawlers';
import { config, proxy } from '@/proxy';

const upsert = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/client', () => ({ getSupabaseAdmin: () => ({ from: () => ({ upsert: (...args: unknown[]) => ({ abortSignal: () => upsert(...args) }) }) }) }));

describe('route addresses', () => {
  it('groups a city\'s airports into one page', () => {
    expect(routeForAirports('LGA', 'LGW')?.slug).toBe('new-york-to-london');
    expect(parseRouteSlug('new-york-to-london')).toMatchObject({ from: { airports: ['JFK', 'LGA'] }, to: { name: 'London' } });
  });

  it('keeps cities with the same name apart', () => {
    expect(routeForAirports('SJC', 'SJO')?.slug).toBe('san-jose-united-states-to-san-jose-costa-rica');
  });

  it('gives every airport an address that leads back to it', () => {
    for (const code of Object.keys(AIRPORT_INFO)) {
      const route = routeForAirports(code, code === 'SYD' ? 'LHR' : 'SYD');
      expect(parseRouteSlug(route!.slug)?.from.airports).toContain(code);
    }
  });

  it('rejects unknown, partial and same-city routes', () => {
    for (const slug of ['new-york', 'new-york-to-atlantis', 'london-to-london', 'New-York-to-London', 'a-to-b-to-c']) {
      expect(parseRouteSlug(slug)).toBeNull();
    }
  });

  it('measures distance', () => {
    expect(distanceMiles(routeForAirports('JFK', 'LHR')!)).toBeGreaterThan(3400);
    expect(distanceMiles(routeForAirports('JFK', 'LHR')!)).toBeLessThan(3500);
  });
});

describe('fare summaries', () => {
  const fare = (departureDate: string, price: number) => ({ departureDate, price }) as RouteFare;

  it('picks the cheapest fare of each month, in date order', () => {
    const picked = cheapestByMonth([fare('2027-04-06', 300), fare('2027-03-02', 500), fare('2027-03-09', 450)]);
    expect(picked.map((f) => f.price)).toEqual([450, 300]);
  });

  it('combines airports, and leaves out routes with too few fares', () => {
    const pair = (origin: string, destination: string, fares: number, minPrice: number) =>
      ({ origin, destination, fares, minPrice, lastSeen: '2026-12-30T00:00:00Z' });
    const routes = summarizeCityRoutes([pair('JFK', 'LHR', 2, 500), pair('LGA', 'LHR', 1, 450), pair('JFK', 'NRT', 2, 700)]);
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({ fares: 3, minPrice: 450, route: { slug: 'new-york-to-london' } });
  });
});

describe('saving fares', () => {
  const found = {
    origin: 'JFK', destination: 'LHR', departureDate: '2027-03-02', returnDate: '2027-03-09',
    price: 400, airline: 'Test Air', stops: 0, seenAt: '2026-12-31 09:15:00 UTC',
  };

  beforeEach(() => {
    upsert.mockReset().mockResolvedValue({ error: null });
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service');
  });

  it('keeps the cheapest fare for the dates, and the time it was really seen', async () => {
    const { saveRouteFares } = await import('@/lib/supabase/route-fares');
    await saveRouteFares([{ ...found, price: 450 }, found, { ...found, price: 420 }], 7);
    expect(upsert.mock.calls[0][0]).toEqual([expect.objectContaining({ price: 400, observed_at: '2026-12-31T09:15:00.000Z' })]);
  });

  it('skips fares whose dates or time are uncertain', async () => {
    const { saveRouteFares } = await import('@/lib/supabase/route-fares');
    await saveRouteFares([
      { ...found, seenAt: undefined },
      { ...found, returnDate: undefined },
      { ...found, departureDate: '2027-03-04' },
      { ...found, destination: 'XXX' },
    ], 7);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('does not break a search when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    upsert.mockRejectedValue(new Error('offline'));
    const { saveRouteFares } = await import('@/lib/supabase/route-fares');
    await expect(saveRouteFares([found], 7)).resolves.toBeUndefined();
  });
});

describe('crawlers', () => {
  const ask = (userAgent: string) =>
    proxy(new NextRequest('http://x/api/search/stream', { method: 'POST', headers: { 'user-agent': userAgent } })).status;

  it('cannot start a search', () => {
    expect(ask('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(403);
    expect(ask('Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.2)')).toBe(403);
    expect(ask('Mozilla/5.0 (compatible; bingbot/2.0)')).toBe(403);
  });

  it('are kept out of every route that starts a paid search', () => {
    expect(config.matcher).toEqual(['/api/search/:path*', '/api/trending-flights', '/api/price-history']);
  });

  it('does not block people', () => {
    expect(ask('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1')).toBe(200);
    expect(isCrawler('Mozilla/5.0 (Linux; Android 13; CUBOT X70) Chrome/120')).toBe(false);
    expect(isCrawler(null)).toBe(false);
  });
});
