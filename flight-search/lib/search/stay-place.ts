import { fetchPlaces } from '@/hooks/useAutocomplete';
import { REGIONS } from '../geo/region-map';
import { withoutAccents } from '../utils/without-accents';

/** True for a place picked in a hotel search, and false for an airport, a region or "anywhere". */
export function isStayPlace(destination: string): boolean {
  const name = destination.toLowerCase();
  return Boolean(destination) && !/^[A-Z]{3}$/.test(destination) && name !== 'anywhere' && !(name in REGIONS);
}

/**
 * The main airport of a place picked for hotels, such as London. Null for a place without its own,
 * and for a smaller namesake: Portland, Maine must not become Portland, Oregon.
 */
export async function airportFor(place: string): Promise<{ value: string; label: string } | null> {
  const city = withoutAccents(place.split(',')[0]);
  const country = place.split(', ').at(-1);
  const [places, airports] = await Promise.all([
    fetchPlaces(city, 'stay').catch(() => []),
    fetchPlaces(city, 'destination').catch(() => []),
  ]);
  const inCountry = places.filter((p) => p.subType === 'PLACE' && p.name.split(', ').at(-1) === country);
  const main = inCountry.find((p) => withoutAccents(p.cityName.split(',')[0]) === city);
  if (main?.name !== place) return null;

  const local = airports.filter((a) => a.iataCode && a.countryName === country);
  // Some islands name their airport and not its town: Santorini.
  const airport = local.find((a) => withoutAccents(a.cityName) === city) ?? local.find((a) => withoutAccents(a.name).startsWith(`${city} `));
  return airport ? { value: airport.iataCode, label: `${airport.cityName || airport.name} (${airport.iataCode})` } : null;
}
