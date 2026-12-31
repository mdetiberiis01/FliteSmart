'use client';

import { getBookingLink } from '@/lib/booking/booking-link';
import { useReturnLeg } from '@/hooks/useReturnLeg';
import { formatPrice } from '@/lib/utils/format-price';
import { DealBadge } from './DealBadge';
import { FlightLegs } from './FlightLegs';
import type { FlightResultProps } from './FlightRow';
import { PriceHistory } from './PriceHistory';
import { SaveFlightButton } from './SaveFlightButton';

export function FlightCard({ result, cabinClass, travelers, tripType = 'roundtrip' }: FlightResultProps) {
  const returnState = useReturnLeg(result, cabinClass);
  const { price, returnLeg } = returnState;
  const link = getBookingLink(result, cabinClass, travelers);
  const city = result.destinationCity || result.destination;

  return (
    <article className="panel flex flex-col hover:border-slate-400 transition-colors">
      <div className="flex items-start justify-between gap-4 p-5 pb-4">
        <div className="min-w-0">
          <h3 className="text-lg leading-6 font-semibold text-slate-900">{city}</h3>
          <p className="text-sm text-slate-600 mb-2">{result.destinationCountry}</p>
          <DealBadge rating={result.dealRating} percent={result.dealPercent} />
        </div>
        <div className="text-right shrink-0">
          <p className="text-2xl leading-8 font-bold text-slate-900 tabular-nums">{formatPrice(price, result.currency)}</p>
          <p className="text-[13px] text-slate-600">per person</p>
          <div className="-mr-2 mt-1">
            <SaveFlightButton result={{ ...result, price, returnLeg }} cabinClass={cabinClass} travelers={travelers} tripType={tripType} />
          </div>
        </div>
      </div>
      <div className="px-5 pb-4 flex-1"><FlightLegs result={result} returnState={returnState} oneWay={tripType === 'oneway'} /></div>
      {result.priceHistory.length > 1 && (
        <div className="px-5 py-4 border-t border-slate-200"><PriceHistory result={result} /></div>
      )}
      <div className="px-5 pb-5">
        <a
          href={link.url}
          target="_blank"
          rel={link.isPartner ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}
          aria-label={`View deal to ${city} for ${formatPrice(price, result.currency)} on ${link.siteName}`}
          className="btn btn-primary w-full"
        >
          View deal
        </a>
        <p className="mt-1 text-center text-xs text-slate-600">{link.siteName}</p>
      </div>
    </article>
  );
}
