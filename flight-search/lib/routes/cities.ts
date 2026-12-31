import { AIRPORT_INFO, getAirportCoords } from '../geo/airport-lookup';

export interface City {
  slug: string;
  name: string;
  country: string;
  airports: string[]; // main airport first
}

export interface CityRoute {
  slug: string;
  from: City;
  to: City;
}

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function buildCities(): City[] {
  const cities = new Map<string, City>();
  for (const [code, { city, country }] of Object.entries(AIRPORT_INFO)) {
    const key = `${city}|${country}`;
    const existing = cities.get(key);
    if (existing) existing.airports.push(code);
    else cities.set(key, { slug: slugify(city), name: city, country, airports: [code] });
  }

  // Cities that share a name, such as San Jose and San José, get their country added.
  const uses = new Map<string, number>();
  for (const { slug } of cities.values()) uses.set(slug, (uses.get(slug) ?? 0) + 1);
  return [...cities.values()].map((city) =>
    uses.get(city.slug)! > 1 ? { ...city, slug: `${city.slug}-${slugify(city.country)}` } : city
  );
}

const CITIES = buildCities();
const BY_SLUG = new Map(CITIES.map((city) => [city.slug, city]));
const BY_AIRPORT = new Map(CITIES.flatMap((city) => city.airports.map((code) => [code, city] as const)));

function makeRoute(from: City | undefined, to: City | undefined): CityRoute | null {
  if (!from || !to || from === to) return null;
  return { slug: `${from.slug}-to-${to.slug}`, from, to };
}

/** Reads a page address such as "new-york-to-london". Returns null for anything we don't know. */
export function parseRouteSlug(slug: string): CityRoute | null {
  const parts = slug.split('-to-');
  if (parts.length !== 2) return null;
  return makeRoute(BY_SLUG.get(parts[0]), BY_SLUG.get(parts[1]));
}

export function routeForAirports(origin: string, destination: string): CityRoute | null {
  return makeRoute(BY_AIRPORT.get(origin), BY_AIRPORT.get(destination));
}

/** Straight-line distance between the two cities' main airports. */
export function distanceMiles({ from, to }: CityRoute): number | null {
  const a = getAirportCoords(from.airports[0]);
  const b = getAirportCoords(to.airports[0]);
  if (!a || !b) return null;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return Math.round(2 * 3959 * Math.asin(Math.sqrt(h)));
}
