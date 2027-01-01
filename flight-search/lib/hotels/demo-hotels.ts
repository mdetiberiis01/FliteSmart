import type { Hotel } from '@/types/stay';
import type { HotelLookup } from '../serpapi/hotel-search';
import { googleHotelUrl } from './google-hotels-url';

const SAMPLES = [
  { name: 'Sample Station Inn', stars: 2, rating: 3.9, reviews: 812, night: 74 },
  { name: 'Sample Garden Hotel', stars: 3, rating: 4.2, reviews: 2140, night: 96 },
  { name: 'Sample Central Hotel', stars: 4, rating: 4.4, reviews: 3675, night: 148 },
  { name: 'Sample Grand Hotel', stars: 5, rating: 4.7, reviews: 1298, night: 265 },
];

/** Sample hotels for mock mode. No lookups are made. */
export function demoHotels(lookup: HotelLookup): Hotel[] {
  const month = Number(lookup.checkIn.slice(5, 7));
  const season = [0.85, 0.85, 0.95, 1, 1.05, 1.2, 1.25, 1.2, 1.05, 1, 0.9, 1.1][month - 1];
  return SAMPLES.filter((h) => h.stars >= (lookup.minStars ?? 0)).map(({ night, ...hotel }) => {
    const nightlyPrice = Math.round(night * season);
    const token = `sample-${hotel.stars}`;
    return {
      ...hotel,
      token,
      nightlyPrice,
      stayPrice: Math.round(nightlyPrice * lookup.nights * 1.14),
      taxesIncluded: true,
      bookingUrl: googleHotelUrl({ token, name: hotel.name, city: lookup.city }, lookup),
    };
  });
}
