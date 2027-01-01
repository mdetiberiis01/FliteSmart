import type { SerpApiHotelProperty, SerpApiHotelsResponse } from '@/types/serpapi';
import type { Hotel } from '@/types/stay';
import { googleHotelUrl } from '../hotels/google-hotels-url';
import { SEARCH_REUSE_SECONDS } from '../search/search-budget';
import { hasSerpApiKey, serpApiSearch } from './request';

export interface HotelLookup {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number; // in one room
  minStars?: number;
}

/** `failed` separates "could not check" from "checked, and there are no hotels". */
export interface HotelReply {
  hotels: Hotel[];
  failed?: boolean;
}

/** One result card lists this many hotels for its dates. */
const MAX_HOTELS = 6;

function toHotel(property: SerpApiHotelProperty, lookup: HotelLookup): Hotel | null {
  const { name, property_token: token, rate_per_night: night, total_rate: stay } = property;
  if (property.type !== 'hotel' || !name || !token) return null;
  if (lookup.minStars && (property.extracted_hotel_class ?? 0) < lookup.minStars) return null;

  const { checkIn, checkOut, nights, adults } = lookup;
  const perNight = (price?: number) => (price ? price * nights : undefined);
  const withTaxes = stay?.extracted_after_taxes_fees || perNight(night?.extracted_after_taxes_fees);
  const stayPrice = withTaxes || stay?.extracted_lowest || perNight(night?.extracted_lowest);
  if (!stayPrice) return null;

  return {
    token,
    name,
    stars: property.extracted_hotel_class,
    rating: property.overall_rating,
    reviews: property.reviews,
    imageUrl: property.images?.[0]?.thumbnail,
    stayPrice,
    taxesIncluded: Boolean(withTaxes),
    nightlyPrice: night?.extracted_before_taxes_fees || night?.extracted_display_price,
    bookingUrl: googleHotelUrl({ token, name, city: lookup.city }, { checkIn, checkOut, nights, adults }),
  };
}

/**
 * The cheapest hotels in a city for one stay, priced for one room. Costs one paid search, unless
 * the same stay was looked up recently.
 */
export async function searchHotels(lookup: HotelLookup): Promise<HotelReply> {
  if (!hasSerpApiKey()) {
    console.error('[serpapi] SERPAPI_KEY is not set, so no hotel prices will be returned');
    return { hotels: [], failed: true };
  }
  const { city, country, checkIn, checkOut, adults, minStars } = lookup;
  try {
    const data = await serpApiSearch<SerpApiHotelsResponse>({
      engine: 'google_hotels',
      q: `hotels in ${[city, country].filter(Boolean).join(', ')}`,
      check_in_date: checkIn,
      check_out_date: checkOut,
      adults: String(adults),
      sort_by: '3', // lowest price
      rating: '7', // guests rate it 3.5 or higher
      ...(minStars && { hotel_class: [2, 3, 4, 5].filter((stars) => stars >= minStars).join(',') }),
    }, SEARCH_REUSE_SECONDS);

    const hotels = (data.properties ?? []).map((p) => toHotel(p, lookup)).filter((h) => h !== null);
    // A price without its taxes looks cheaper than it is, so it can't be ranked against full prices.
    const full = hotels.filter((h) => h.taxesIncluded);
    return {
      hotels: (full.length ? full : hotels).sort((a, b) => a.stayPrice - b.stayPrice).slice(0, MAX_HOTELS),
    };
  } catch (err) {
    console.error('[serpapi] hotels', err);
    return { hotels: [], failed: true };
  }
}
