import type { SearchResult } from '@/types/search';
import { getBookingLinks } from '@/lib/booking/booking-link';
import { formatPrice } from '@/lib/utils/format-price';

interface Props {
  /** With the price and return flight on screen, which can be newer than the search result's. */
  result: SearchResult;
  cabinClass?: string;
  travelers?: number;
  label?: string;
}

export function DealLinks({ result, cabinClass, travelers, label = 'View deal' }: Props) {
  const { main, compare } = getBookingLinks(result, cabinClass, travelers);
  const city = result.destinationCity || result.destination;
  return (
    <div className="text-center">
      <a
        href={main.url}
        target="_blank"
        rel={main.isPartner ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}
        aria-label={`${label} to ${city} for ${formatPrice(result.price, result.currency)} on ${main.siteName}`}
        className="btn btn-primary w-full"
      >
        {label}
      </a>
      <p className="mt-1 text-xs text-slate-600">{main.siteName}</p>
      {compare && (
        <a
          href={compare.url}
          target="_blank"
          rel="sponsored noopener noreferrer"
          aria-label={`Compare flights to ${city} on ${compare.siteName}`}
          className="link mt-1.5 inline-block text-[13px]"
        >
          Compare on {compare.siteName}
        </a>
      )}
    </div>
  );
}
