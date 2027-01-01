'use client';

import { useState } from 'react';
import { useSearchStream } from '@/hooks/useSearchStream';
import { hasBookingPartner } from '@/lib/booking/booking-link';
import type { SearchParams } from '@/types/search';
import type { StayResult } from '@/types/stay';
import { byTotal } from '@/lib/hotels/totals';
import { FlightRowSkeleton } from './FlightCardSkeleton';
import { SearchFailed, SearchNotices, SearchStatus } from './SearchNotices';
import { StayRow } from './StayRow';

type StaySort = 'price' | 'date' | 'rating';

const SORTS: { key: StaySort; label: string }[] = [
  { key: 'price', label: 'Cheapest' },
  { key: 'date', label: 'Soonest' },
  { key: 'rating', label: 'Guest rating' },
];

const startDate = (stay: StayResult) => stay.flight?.departureDate ?? stay.checkIn;

/** Keeps the lowest total for each destination and month. */
function cheapestPerMonth(stays: StayResult[]): StayResult[] {
  const best = new Map<string, StayResult>();
  for (const stay of stays) {
    const key = `${stay.destination}-${startDate(stay).slice(0, 7)}`;
    const existing = best.get(key);
    if (!existing || byTotal(stay, existing) < 0) best.set(key, stay);
  }
  return [...best.values()].sort(byTotal);
}

function sortStays(stays: StayResult[], sortBy: StaySort): StayResult[] {
  return [...stays].sort((a, b) => {
    const byPrice = byTotal(a, b);
    if (sortBy === 'date') return startDate(a).localeCompare(startDate(b)) || byPrice;
    if (sortBy === 'rating') return (b.hotels[0].rating ?? 0) - (a.hotels[0].rating ?? 0) || byPrice;
    return byPrice;
  });
}

interface Props {
  params: SearchParams;
  originName: string;
  place: string;
}

export function StayResults({ params, originName, place }: Props) {
  const { results, isLoading, error, incomplete, limit, retry } = useSearchStream<StayResult>(params, cheapestPerMonth);
  const [sortBy, setSortBy] = useState<StaySort>('price');
  const isCombo = params.mode === 'combo';
  const noun = isCombo ? 'trip' : 'stay';
  const nouns = `${noun}${results.length !== 1 ? 's' : ''}`;

  if (error && !results.length) return <SearchFailed message={error} onRetry={retry} />;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl leading-8 font-bold text-navy tracking-tight">
            {isCombo ? `${originName} to ${place}, flight + hotel` : place === 'Anywhere' ? 'Hotels anywhere' : `Hotels in ${place.replace(/ \([A-Z]{3}\)$/, '')}`}
          </h1>
          <SearchStatus isLoading={isLoading}>
            {!isLoading
              ? `${results.length} ${nouns}`
              : results.length
                ? `${results.length} found so far, still searching`
                : isCombo ? 'Searching flights and hotels for the lowest total' : 'Searching hotels for the lowest prices'}
          </SearchStatus>
        </div>
        {results.length > 1 && (
          <div role="group" aria-label="Sort by" className="flex flex-wrap gap-2">
            {SORTS.map(({ key, label }) => (
              <button key={key} type="button" aria-pressed={sortBy === key} onClick={() => setSortBy(key)} className="choice">
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <SearchNotices
        noun="prices"
        isSample={!isLoading && results.length > 0 && results.every((r) => r.dataSource === 'demo')}
        stoppedEarly={Boolean(error)}
        incomplete={incomplete}
        limit={limit}
        stillShown={isCombo ? 'free fares and saved prices' : 'prices saved from recent searches'}
        hasResults={results.length > 0}
        onRetry={retry}
      />

      {results.length > 0 ? (
        <div className="space-y-3">
          {sortStays(results, sortBy).map((result) => (
            <StayRow key={result.id} result={result} cabinClass={params.cabinClass} showHotels={!isLoading && results.length === 1} />
          ))}
        </div>
      ) : isLoading ? (
        <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <FlightRowSkeleton key={i} />)}</div>
      ) : !limit && (
        <div className="panel px-6 py-12 text-center">
          <h2 className="text-xl font-semibold text-slate-900">No {noun}s found</h2>
          <p className="mt-2 text-[15px] text-slate-600">
            {isCombo && params.tripDays === 1
              ? 'Overnight flights leave no night for a hotel on a 1-day trip. Choose a longer trip in the search bar above.'
              : `Change your dates or destination in the search bar above${params.hotelStars ? ', or choose “Any hotel”' : ''}.`}
          </p>
        </div>
      )}

      <p className="mt-4 text-[13px] leading-5 text-slate-600">
        {isCombo && hasBookingPartner() && 'We may earn a commission when you book on Aviasales. It doesn’t change the order of results. '}
        Prices can change before you book. Hotel prices come from Google Hotels, for hotels that guests rate 3.5 or higher, with two people to a room.
      </p>
    </>
  );
}
