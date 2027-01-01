import { getAirportCoords } from './airport-lookup';

/** Used when we can't tell where a visitor is, or find too few fares from near them. */
export const DEFAULT_ORIGIN = 'JFK';

// Big airports only: free fares come from other people's searches, and small airports have few.
const HUBS = [
  'JFK', 'BOS', 'PHL', 'IAD', 'CLT', 'ATL', 'MCO', 'MIA', 'DTW', 'ORD', 'MSP', 'DFW', 'DEN', 'PHX', 'LAS', 'LAX', 'SFO', 'SEA', 'HNL',
  'YYZ', 'YUL', 'YVR', 'MEX', 'BOG', 'GRU', 'EZE',
  'LHR', 'MAN', 'DUB', 'CDG', 'AMS', 'FRA', 'MAD', 'FCO', 'ARN', 'WAW', 'ATH', 'IST',
  'DXB', 'DEL', 'BOM', 'BKK', 'SIN', 'HKG', 'ICN', 'NRT', 'SYD', 'MEL', 'AKL', 'JNB', 'LOS', 'NBO', 'CAI',
];

/** The closest big airport to a visitor, from the rough location Vercel adds to each request. */
export function guessOrigin(headers: Headers): string {
  const lat = parseFloat(headers.get('x-vercel-ip-latitude') ?? '');
  const lon = parseFloat(headers.get('x-vercel-ip-longitude') ?? '');
  if (Number.isNaN(lat) || Number.isNaN(lon)) return DEFAULT_ORIGIN;

  const rad = (deg: number) => (deg * Math.PI) / 180;
  // Cosine of the angle between two points on the globe: the larger it is, the closer they are.
  const closeness = (code: string) => {
    const [hubLat, hubLon] = getAirportCoords(code)!;
    return Math.sin(rad(lat)) * Math.sin(rad(hubLat))
      + Math.cos(rad(lat)) * Math.cos(rad(hubLat)) * Math.cos(rad(hubLon - lon));
  };
  return HUBS.reduce((best, code) => (closeness(code) > closeness(best) ? code : best));
}
