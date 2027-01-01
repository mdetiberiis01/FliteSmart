'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { SearchMode, SearchParams, SearchResult } from '@/types/search';
import { ResultsGrid } from '@/components/results/ResultsGrid';
import { SearchFailed, SearchNotices, SearchStatus } from '@/components/results/SearchNotices';
import { StayResults } from '@/components/results/StayResults';
import { Bell, Map as MapIcon } from 'lucide-react';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { useAuth } from '@/lib/auth-context';
import { SearchForm } from '@/components/search/SearchForm';
import { flexibilityLabel } from '@/components/search/DateFlexibilityPicker';
import { tripLengthLabel } from '@/components/search/TripLengthPicker';
import { useSearchForm } from '@/hooks/useSearchForm';
import { useSearchStream } from '@/hooks/useSearchStream';
import dynamic from 'next/dynamic';

function clientDedup(results: SearchResult[]): SearchResult[] {
  const map = new Map<string, SearchResult>();
  for (const r of results) {
    const key = `${r.destination}-${(r.departureDate ?? '').slice(0, 7)}`;
    const existing = map.get(key);
    if (!existing || r.price < existing.price) map.set(key, r);
  }
  return Array.from(map.values()).sort((a, b) => a.price - b.price);
}

const DestinationMap = dynamic(
  () => import('@/components/map/DestinationMap').then((m) => m.DestinationMap),
  { ssr: false }
);

interface FlightResultsProps {
  params: SearchParams & Required<Pick<SearchParams, 'cabinClass' | 'travelers' | 'tripType'>>;
  originName: string;
  place: string;
  alertHref: string;
}

function FlightResults({ params, originName, place, alertHref }: FlightResultsProps) {
  const { results, isLoading, error, incomplete, limit, retry } = useSearchStream<SearchResult>(params, clientDedup);
  const [showMap, setShowMap] = useState(false);
  const { origin, cabinClass, travelers, tripType } = params;

  if (error && !results.length) return <SearchFailed message={error} onRetry={retry} />;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl leading-8 font-bold text-navy tracking-tight">{originName} to {place}</h1>
          <SearchStatus isLoading={isLoading}>
            {isLoading
              ? results.length ? `${results.length} found so far, still searching` : 'Searching airlines for the lowest fares'
              : `${results.length} flight${results.length !== 1 ? 's' : ''}`}
          </SearchStatus>
        </div>
        <div className="flex gap-2">
          {(isLoading || results.length > 0) && (
            <button type="button" disabled={!results.length} onClick={() => setShowMap((m) => !m)} aria-expanded={showMap} className="btn btn-secondary btn-sm">
              <MapIcon className="w-4 h-4" aria-hidden="true" />
              {showMap ? 'Hide map' : 'Show map'}
            </button>
          )}
          <a href={alertHref} className="btn btn-secondary btn-sm">
            <Bell className="w-4 h-4" aria-hidden="true" />
            Track prices
          </a>
        </div>
      </div>

      <SearchNotices
        noun="fares"
        isSample={!isLoading && results.length > 0 && results.every((r) => r.dataSource === 'demo')}
        stoppedEarly={Boolean(error)}
        incomplete={incomplete}
        limit={limit}
        stillShown="free and saved fares"
        hasResults={results.length > 0}
        onRetry={retry}
      />

      {showMap && results.length > 0 && (
        <div className="mb-4"><DestinationMap results={results} origin={origin} cabinClass={cabinClass} travelers={travelers} /></div>
      )}

      {/* With nothing to show, the notice above says why. */}
      {!(limit && !results.length) && (
        <ResultsGrid results={results} isLoading={isLoading} cabinClass={cabinClass} travelers={travelers} tripType={tripType} />
      )}
    </>
  );
}

const MODES: SearchMode[] = ['flights', 'hotels', 'combo'];

function ResultsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);

  const mode = MODES.find((m) => m === searchParams.get('mode')) ?? 'flights';
  const hotelsOnly = mode === 'hotels';
  const origin = searchParams.get('origin') || '';
  const originName = searchParams.get('originName') || origin;
  const destination = searchParams.get('destination') || '';
  const destinationLabel = searchParams.get('destinationLabel') || destination;
  const flexibility = (searchParams.get('flexibility') || 'anytime') as SearchParams['flexibility'];
  const customDateStart = searchParams.get('customDateStart') || undefined;
  const customDateEnd = searchParams.get('customDateEnd') || undefined;
  const tripDays = parseInt(searchParams.get('tripDays') || '7', 10);
  const cabinClass = (searchParams.get('cabinClass') || 'economy') as NonNullable<SearchParams['cabinClass']>;
  const travelers = parseInt(searchParams.get('travelers') || '1', 10);
  const maxBudget = parseInt(searchParams.get('maxBudget') || '0', 10);
  const hotelStars = parseInt(searchParams.get('hotelStars') || '0', 10) || 0;
  const tripType = mode === 'flights' && searchParams.get('tripType') === 'oneway' ? 'oneway' : 'roundtrip';
  const canSearch = Boolean(destination && (origin || hotelsOnly));

  const form = useSearchForm({
    mode,
    hotelStars,
    origin,
    originName,
    destination,
    destinationLabel: searchParams.get('destinationLabel') || undefined,
    flexibility,
    customDateStart,
    customDateEnd,
    tripDays,
    tripType,
    travelers,
    cabinClass,
  });

  useEffect(() => {
    if (!canSearch) router.push('/');
  }, [canSearch, router]);

  const params: FlightResultsProps['params'] = {
    mode,
    hotelStars: hotelStars || undefined,
    origin,
    originName,
    destination,
    destinationLabel,
    flexibility,
    tripType,
    tripDays,
    cabinClass,
    travelers,
    maxBudget: maxBudget || undefined,
    customDateStart,
    customDateEnd,
  };

  const place = destinationLabel === 'anywhere' ? 'Anywhere' : destinationLabel;
  const route = hotelsOnly ? `Hotels in ${place}` : `${originName} to ${place}`;
  const summary = [
    flexibilityLabel(flexibility, customDateStart, customDateEnd),
    hotelsOnly ? tripLengthLabel(tripDays, 'night')
      : mode === 'combo' ? `${tripLengthLabel(tripDays)}, flight + hotel`
      : tripType === 'oneway' ? 'one way' : `${tripLengthLabel(tripDays)}, round trip`,
    travelers === 1 ? '1 traveler' : `${travelers} travelers`,
  ].join(' · ');
  // The public alerts page lets people sign up or sign in once they have filled in the alert.
  const alertHref = `${user ? '/account/add-alert' : '/alerts'}?${new URLSearchParams({
    origin, originName, destination, destinationLabel: place, flexibility, tripDays: String(tripDays),
    ...(flexibility === 'custom' && { customDateStart: customDateStart ?? '', customDateEnd: customDateEnd ?? '' }),
  })}`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      <Nav activePage="flights" />

      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-3">
          <button
            type="button"
            onClick={() => setEditing((e) => !e)}
            aria-expanded={editing}
            className="lg:hidden w-full flex items-center justify-between gap-3 text-left"
          >
            <span className="min-w-0">
              <span className="block font-semibold text-slate-900 truncate">{route}</span>
              <span className="block text-[13px] text-slate-600 truncate">{summary}</span>
            </span>
            <span className="link shrink-0">{editing ? 'Close' : 'Edit'}</span>
          </button>
          <div className={editing ? 'mt-3 lg:mt-0' : 'hidden lg:block'}>
            <SearchForm hook={form} />
          </div>
        </div>
      </div>

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 py-6">
        {canSearch && (mode === 'flights'
          ? <FlightResults params={params} originName={originName} place={place} alertHref={alertHref} />
          : <StayResults params={params} originName={originName} place={place} />)}
      </main>

      <Footer />
    </div>
  );
}

/** What the server sends, so the page has a shape before its code arrives. */
function ResultsOutline() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      <Nav activePage="flights" />
      <div className="bg-white border-b border-slate-200 h-[69px] lg:h-[173px]" />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 py-6">
        <div className="mb-4 h-[100px] sm:h-[52px]">
          <h1 className="text-2xl leading-8 font-bold text-navy tracking-tight">Searching</h1>
        </div>
        <ResultsGrid results={[]} isLoading />
      </main>
      <Footer />
    </div>
  );
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<ResultsOutline />}>
      <SearchResults />
    </Suspense>
  );
}

/** Remounts for each search, so the form and results always match the address bar. */
function SearchResults() {
  return <ResultsContent key={useSearchParams().toString()} />;
}
