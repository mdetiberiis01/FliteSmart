'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { SearchResult } from '@/types/search';
import { getBookingLink } from '@/lib/booking/booking-link';
import { useReturnLeg } from '@/hooks/useReturnLeg';
import { formatPrice } from '@/lib/utils/format-price';
import { DealBadge } from './DealBadge';
import { FlightLegs } from './FlightLegs';
import { PriceHistory } from './PriceHistory';
import { SaveFlightButton } from './SaveFlightButton';

export interface FlightResultProps {
  result: SearchResult;
  cabinClass?: string;
  travelers?: number;
  tripType?: 'roundtrip' | 'oneway';
}

export function FlightRow({ result, cabinClass, travelers, tripType = 'roundtrip' }: FlightResultProps) {
  const [showHistory, setShowHistory] = useState(false);
  const historyId = useId();
  const returnState = useReturnLeg(result, cabinClass);
  const { price, returnLeg } = returnState;
  const link = getBookingLink(result, cabinClass, travelers);
  const city = result.destinationCity || result.destination;

  return (
    <article className="panel hover:border-slate-400 transition-colors">
      <div className="flex flex-col sm:flex-row">
        <div className="flex-1 min-w-0 p-4 sm:p-5">
          <div className="mb-2 flex items-start justify-between gap-3">
            <h3 className="pt-1.5 text-[15px] text-slate-600">
              <span className="font-semibold text-slate-900">{city}</span>
              {result.destinationCountry && `, ${result.destinationCountry}`}
            </h3>
            <SaveFlightButton result={{ ...result, price, returnLeg }} cabinClass={cabinClass} travelers={travelers} tripType={tripType} />
          </div>
          <FlightLegs result={result} returnState={returnState} oneWay={tripType === 'oneway'} />
          {result.priceHistory.length > 1 && (
            <button
              type="button"
              onClick={() => setShowHistory((s) => !s)}
              aria-expanded={showHistory}
              aria-controls={historyId}
              className="mt-3 -mb-1 h-8 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline underline-offset-2"
            >
              Price history
              <ChevronDown className={`w-4 h-4 ${showHistory ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex sm:flex-col items-center sm:items-stretch justify-between sm:justify-center gap-3 sm:w-48 p-4 sm:p-5 border-t sm:border-t-0 sm:border-l border-slate-200">
          <div>
            <DealBadge rating={result.dealRating} percent={result.dealPercent} />
            <p className="mt-1 text-2xl leading-8 font-bold text-slate-900 tabular-nums">{formatPrice(price, result.currency)}</p>
            <p className="text-[13px] leading-5 text-slate-600">per person</p>
          </div>
          <div className="sm:text-center">
            <a
              href={link.url}
              target="_blank"
              rel={link.isPartner ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}
              aria-label={`View deal to ${city} for ${formatPrice(price, result.currency)} on ${link.siteName}`}
              className="btn btn-primary sm:w-full"
            >
              View deal
            </a>
            <p className="mt-1 text-center text-xs text-slate-600">{link.siteName}</p>
          </div>
        </div>
      </div>
      {showHistory && (
        <div id={historyId} className="border-t border-slate-200 p-4 sm:p-5">
          <PriceHistory result={result} />
        </div>
      )}
    </article>
  );
}
