import { unstable_cache } from 'next/cache';
import { searchFlights } from '../serpapi/flight-search';
import { hasSerpApiKey } from '../serpapi/request';
import { getSerpApiPlan } from '../serpapi/account';
import { LOOKUPS_KEPT_FOR_ALERTS, TRENDING_REUSE_SECONDS } from '../search/search-budget';
import { getCityRoutes, getRouteFares, saveRouteFares } from '../supabase/route-fares';
import { cheapest, cheapestByMonth, CityRouteSummary, RouteFare } from '../routes/summarize';
import { CityRoute } from '../routes/cities';
import type { PricePoint } from '@/types/search';

const DAY_MS = 86_400_000;
const ROUTES_TO_COMPARE = 6;
/** Fewer months than this don't show how much the month matters. */
const MIN_MONTHS = 4;
const MIN_HISTORY_DAYS = 14;

const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

export interface MonthPrices {
  route: CityRoute;
  months: RouteFare[];
}

export interface PriceExample {
  from: string;
  to: string;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  price: number;
  airline: string;
  stops: number;
  seenAt: string;
  history: PricePoint[];
}

/** The saved route with fares in the most months. Free: these fares come from earlier searches. */
export async function findMonthPrices(routes: CityRouteSummary[]): Promise<MonthPrices | null> {
  const soonest = daysFromNow(3); // the page is kept for a while, and a trip mustn't leave meanwhile
  const options = await Promise.all(routes.slice(0, ROUTES_TO_COMPARE).map(async ({ route }) => ({
    route,
    months: cheapestByMonth((await getRouteFares(route)).filter((fare) => fare.departureDate > soonest)),
  })));
  const best = options.reduce<MonthPrices | null>((a, b) => (!a || b.months.length > a.months.length ? b : a), null);
  return best && best.months.length >= MIN_MONTHS ? best : null;
}

/**
 * One real trip with its price on each recent day. This is the homepage's only paid lookup: one
 * every 3 days, about 10 a month, however many people visit. It stops when the plan runs low.
 */
const loadPriceExample = unstable_cache(async (_block: number): Promise<PriceExample | null> => {
  const plan = await getSerpApiPlan();
  if (!plan) throw new Error('SerpApi did not say what is left of the plan');
  if (plan.searchesLeft <= LOOKUPS_KEPT_FOR_ALERTS) return null;

  const choice = await findMonthPrices(await getCityRoutes());
  const trip = choice && cheapest(choice.months.filter((fare) => fare.departureDate > daysFromNow(21)));
  if (!choice || !trip) return null;

  const { origin, destination, departureDate, returnDate } = trip;
  const reply = await searchFlights(origin, destination, departureDate, returnDate, 'economy', TRENDING_REUSE_SECONDS);
  if (reply.failed) throw new Error('the lookup failed');
  const [fare] = reply.flights;
  if (!fare?.seenAt || reply.pricePoints.length < MIN_HISTORY_DAYS) return null;

  const tripDays = Math.round((Date.parse(returnDate) - Date.parse(departureDate)) / DAY_MS);
  await saveRouteFares(reply.flights.map((f) => ({ ...f, origin, destination })), tripDays);

  return {
    from: choice.route.from.name,
    to: choice.route.to.name,
    origin,
    destination,
    departureDate,
    returnDate,
    price: fare.price,
    airline: fare.airline,
    stops: fare.stops,
    seenAt: new Date(fare.seenAt).toISOString(),
    history: reply.pricePoints,
  };
}, ['home-price-example'], { revalidate: TRENDING_REUSE_SECONDS });

async function getPriceExample(): Promise<PriceExample | null> {
  if (!hasSerpApiKey()) return null;
  try {
    return await loadPriceExample(Math.floor(Date.now() / (TRENDING_REUSE_SECONDS * 1000)));
  } catch (err) {
    console.error('[home] no price example:', (err as Error).message);
    return null;
  }
}

/** Everything on the homepage that comes from saved data. Sections without real data are left out. */
export async function getHomeHighlights() {
  let routes: CityRouteSummary[] = [];
  let monthPrices: MonthPrices | null = null;
  try {
    routes = await getCityRoutes();
    monthPrices = await findMonthPrices(routes);
  } catch (err) {
    // After a deploy, failing here makes Next.js keep the last good page. A build has none to keep.
    if (process.env.NEXT_PHASE !== 'phase-production-build') throw err;
    console.error('[home] routes missing from this build:', (err as Error).message);
  }
  return { routes: routes.slice(0, 9), monthPrices, example: await getPriceExample() };
}
