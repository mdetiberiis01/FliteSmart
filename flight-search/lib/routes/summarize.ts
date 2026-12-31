import { CityRoute, routeForAirports } from './cities';

export interface RouteFare {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  price: number;
  airline: string;
  stops: number;
  observedAt: string;
}

/** One pair of airports, as counted by the route_fare_summary view. */
export interface AirportPairSummary {
  origin: string;
  destination: string;
  fares: number;
  minPrice: number;
  lastSeen: string;
}

export interface CityRouteSummary {
  route: CityRoute;
  fares: number;
  minPrice: number;
  lastSeen: string;
}

/** Fewer saved fares than this makes a page too thin to offer to search engines. */
export const MIN_FARES_TO_INDEX = 3;

export function cheapestByMonth(fares: RouteFare[]): RouteFare[] {
  const byMonth = new Map<string, RouteFare>();
  for (const fare of fares) {
    const month = fare.departureDate.slice(0, 7);
    const best = byMonth.get(month);
    if (!best || fare.price < best.price) byMonth.set(month, fare);
  }
  return [...byMonth.values()].sort((a, b) => a.departureDate.localeCompare(b.departureDate));
}

export function cheapest(fares: RouteFare[]): RouteFare | null {
  return fares.reduce<RouteFare | null>((best, fare) => (!best || fare.price < best.price ? fare : best), null);
}

/** Combines airport pairs into city routes with enough fares to be worth a visit, busiest first. */
export function summarizeCityRoutes(pairs: AirportPairSummary[]): CityRouteSummary[] {
  const routes = new Map<string, CityRouteSummary>();
  for (const pair of pairs) {
    const route = routeForAirports(pair.origin, pair.destination);
    if (!route) continue;
    const existing = routes.get(route.slug);
    if (!existing) {
      routes.set(route.slug, { route, fares: pair.fares, minPrice: pair.minPrice, lastSeen: pair.lastSeen });
      continue;
    }
    existing.fares += pair.fares;
    existing.minPrice = Math.min(existing.minPrice, pair.minPrice);
    if (pair.lastSeen > existing.lastSeen) existing.lastSeen = pair.lastSeen;
  }
  return [...routes.values()]
    .filter((summary) => summary.fares >= MIN_FARES_TO_INDEX)
    .sort((a, b) => b.fares - a.fares || a.route.slug.localeCompare(b.route.slug));
}
