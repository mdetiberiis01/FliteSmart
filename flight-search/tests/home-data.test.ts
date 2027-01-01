import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { pickDeal } from '@/lib/deals/pick-deal';
import { formatTrip } from '@/lib/utils/format-date';
import type { FlightResult } from '@/lib/serpapi/flight-search';
import type { CityRouteSummary, RouteFare } from '@/lib/routes/summarize';
import { routeForAirports } from '@/lib/routes/cities';

const mocks = vi.hoisted(() => ({
  findAviasalesFares: vi.fn(), searchFlights: vi.fn(), getSerpApiPlan: vi.fn(), getCityRoutes: vi.fn(), getRouteFares: vi.fn(), saveRouteFares: vi.fn(),
}));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock('@/lib/aviasales/flight-search', () => ({ findAviasalesFares: mocks.findAviasalesFares }));
vi.mock('@/lib/serpapi/flight-search', () => ({ searchFlights: mocks.searchFlights }));
vi.mock('@/lib/serpapi/request', () => ({ hasSerpApiKey: () => true }));
vi.mock('@/lib/serpapi/account', () => ({ getSerpApiPlan: mocks.getSerpApiPlan }));
vi.mock('@/lib/supabase/route-fares', () => ({
  getCityRoutes: mocks.getCityRoutes, getRouteFares: mocks.getRouteFares, saveRouteFares: mocks.saveRouteFares,
}));

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const fare = (price: number, departure = 20) => ({
  price, departureDate: day(departure), returnDate: day(departure + 7), airline: 'Test Air', stops: 1, foundOn: day(0),
}) as FlightResult;

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('deals', () => {
  it('compares the cheapest date with the middle price', () => {
    expect(pickDeal([300, 400, 400, 420, 500, 380].map((p) => fare(p)))).toMatchObject({ fare: { price: 300 }, typicalPrice: 400, percentBelow: 25 });
  });

  it('calls nothing a deal with too few dates, or when prices barely differ', () => {
    expect(pickDeal([100, 400, 400].map((p) => fare(p)))).toBeNull();
    expect(pickDeal([380, 400, 400, 400, 410, 420].map((p) => fare(p)))).toBeNull();
  });

  const ask = async (query = '') => {
    const { GET } = await import('@/app/api/deals/route');
    return (await GET(new NextRequest(`http://x/api/deals${query}`))).json();
  };

  it('uses free fares only, never for trips about to leave, and sorts the best first', async () => {
    const low: Record<string, number> = { LIS: 300, FCO: 200, AMS: 250, MAD: 390 };
    mocks.findAviasalesFares.mockImplementation(async (_from: string, to: string, month: string) =>
      to in low && month === day(5).slice(0, 7) ? [fare(50, 1), fare(low[to]), ...[1, 2, 3, 4, 5].map(() => fare(400))] : []);
    const { deals, originName } = await ask('?origin=bos');
    expect(originName).toBe('Boston');
    expect(deals.map((d: { city: string; price: number }) => [d.city, d.price])).toEqual([['Rome', 200], ['Amsterdam', 250], ['Lisbon', 300]]);
    expect(mocks.searchFlights).not.toHaveBeenCalled();
  });

  it('shows none rather than a thin list, and ignores unknown airports', async () => {
    mocks.findAviasalesFares.mockResolvedValue([]);
    expect((await ask('?origin=SEA')).deals).toEqual([]);
    mocks.findAviasalesFares.mockClear();
    expect((await ask('?origin=QQQ')).deals).toEqual([]);
    expect(mocks.findAviasalesFares).not.toHaveBeenCalled();
  });
});

describe('homepage highlights', () => {
  const route = routeForAirports('JFK', 'LHR')!;
  const routeFare = (departure: number, price: number) => ({
    origin: 'JFK', destination: 'LHR', departureDate: day(departure), returnDate: day(departure + 7), price, airline: 'Test Air', stops: 1, observedAt: day(0),
  }) as RouteFare;
  const history = Array.from({ length: 61 }, (_, i) => ({ month: day(i - 61).slice(0, 7), date: day(i - 61), price: 700 - i }));
  const load = async () => (await import('@/lib/home/highlights')).getHomeHighlights();

  beforeEach(() => {
    mocks.getCityRoutes.mockResolvedValue([{ route, fares: 5, minPrice: 500, lastSeen: day(0) }] as CityRouteSummary[]);
    mocks.getRouteFares.mockResolvedValue([routeFare(1, 90), routeFare(40, 500), routeFare(75, 600), routeFare(110, 650), routeFare(145, 700)]);
    mocks.getSerpApiPlan.mockResolvedValue({ searchesLeft: 800 });
    mocks.searchFlights.mockResolvedValue({ flights: [{ ...fare(510, 40), seenAt: '2027-01-01 09:15:00 UTC' }], pricePoints: history });
  });

  it('prices one real trip and keeps its daily history', async () => {
    const { example, monthPrices } = await load();
    expect(monthPrices!.months.map((m) => m.price)).not.toContain(90);
    expect(mocks.searchFlights).toHaveBeenCalledTimes(1);
    expect(example).toMatchObject({ from: 'New York', to: 'London', departureDate: day(40), price: 510, seenAt: '2027-01-01T09:15:00.000Z' });
    expect(example!.history).toHaveLength(61);
  });

  it('spends nothing when the plan is low or unknown', async () => {
    mocks.getSerpApiPlan.mockResolvedValue({ searchesLeft: 250 });
    expect((await load()).example).toBeNull();
    mocks.getSerpApiPlan.mockResolvedValue(null);
    expect((await load()).example).toBeNull();
    expect(mocks.searchFlights).not.toHaveBeenCalled();
  });

  it('still shows routes when the price lookup fails', async () => {
    mocks.searchFlights.mockResolvedValue({ flights: [], pricePoints: [], failed: true });
    expect(await load()).toMatchObject({ example: null, routes: [{ minPrice: 500 }] });
  });

  it('fails after a deploy so the last good page is kept, but never breaks a build', async () => {
    mocks.getCityRoutes.mockRejectedValue(new Error('offline'));
    await expect(load()).rejects.toThrow('offline');
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    expect(await load()).toMatchObject({ routes: [], monthPrices: null });
    vi.unstubAllEnvs();
  });
});

it('writes trip dates briefly', () => {
  expect(formatTrip('2027-02-07', '2027-02-14')).toBe('Feb 7 – 14');
  expect(formatTrip('2027-02-23', '2027-03-02')).toBe('Feb 23 – Mar 2');
});
