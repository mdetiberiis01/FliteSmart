'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { SearchParams, SearchResult } from '@/types/search';
import { ResultsGrid } from '@/components/results/ResultsGrid';
import { Bell, Map as MapIcon } from 'lucide-react';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { useAuth } from '@/lib/auth-context';
import { SearchForm } from '@/components/search/SearchForm';
import { flexibilityLabel } from '@/components/search/DateFlexibilityPicker';
import { tripLengthLabel } from '@/components/search/TripLengthPicker';
import { useSearchForm } from '@/hooks/useSearchForm';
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

function ResultsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const origin = searchParams.get('origin') || '';
  const originName = searchParams.get('originName') || origin;
  const destination = searchParams.get('destination') || '';
  const destinationLabel = searchParams.get('destinationLabel') || destination;
  const flexibility = (searchParams.get('flexibility') || 'anytime') as SearchParams['flexibility'];
  const tripDays = parseInt(searchParams.get('tripDays') || '7', 10);
  const cabinClass = (searchParams.get('cabinClass') || 'economy') as NonNullable<SearchParams['cabinClass']>;
  const travelers = parseInt(searchParams.get('travelers') || '1', 10);
  const maxBudget = parseInt(searchParams.get('maxBudget') || '0', 10);
  const tripType = (searchParams.get('tripType') || 'roundtrip') as 'roundtrip' | 'oneway';
  const query = searchParams.toString();

  const form = useSearchForm({
    origin,
    originName,
    destination,
    destinationLabel: searchParams.get('destinationLabel') || undefined,
    flexibility,
    customDateStart: searchParams.get('customDateStart') || undefined,
    customDateEnd: searchParams.get('customDateEnd') || undefined,
    tripDays,
    tripType,
    travelers,
    cabinClass,
  });

  useEffect(() => {
    if (!origin || !destination) {
      router.push('/');
      return;
    }

    setIsLoading(true);
    setResults([]);
    setError(null);
    setIncomplete(false);

    const abortController = new AbortController();

    async function runSearch() {
      try {
        const res = await fetch('/api/search/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin,
            originName,
            destination,
            flexibility,
            tripType,
            tripDays,
            cabinClass,
            travelers,
            maxBudget: maxBudget || undefined,
            customDateStart: searchParams.get('customDateStart') || undefined,
            customDateEnd: searchParams.get('customDateEnd') || undefined,
          }),
          signal: abortController.signal,
        });

        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          setError((data as { error?: string }).error || 'Check your connection and try again.');
          setIsLoading(false);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            // A finished search says so, which means this one was cut off.
            setError('The connection dropped before the search finished.');
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';
          for (const event of events) {
            if (!event.startsWith('data: ')) continue;
            try {
              const payload = JSON.parse(event.slice(6)) as { done?: boolean; incomplete?: boolean; error?: string; results?: SearchResult[] };
              if (payload.done) { setIncomplete(Boolean(payload.incomplete)); setIsLoading(false); return; }
              if (payload.error) { setError(payload.error); setIsLoading(false); return; }
              if (payload.results?.length) {
                setResults((prev) => clientDedup([...prev, ...payload.results!]));
              }
            } catch { /* ignore malformed chunks */ }
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setError('Check your connection and try again.');
      } finally {
        if (!abortController.signal.aborted) setIsLoading(false);
      }
    }

    runSearch();

    return () => abortController.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, attempt]);

  const place = destinationLabel === 'anywhere' ? 'Anywhere' : destinationLabel;
  const summary = [
    flexibilityLabel(flexibility, searchParams.get('customDateStart') ?? undefined, searchParams.get('customDateEnd') ?? undefined),
    tripType === 'oneway' ? 'one way' : `${tripLengthLabel(tripDays)}, round trip`,
    travelers === 1 ? '1 traveler' : `${travelers} travelers`,
  ].join(' · ');
  // The public alerts page lets people sign up or sign in once they have filled in the alert.
  const alertHref = `${user ? '/account/add-alert' : '/alerts'}?${new URLSearchParams({
    origin, originName, destination, destinationLabel: place, flexibility, tripDays: String(tripDays),
    ...(flexibility === 'custom' && {
      customDateStart: searchParams.get('customDateStart') ?? '',
      customDateEnd: searchParams.get('customDateEnd') ?? '',
    }),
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
              <span className="block font-semibold text-slate-900 truncate">{originName} to {place}</span>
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
        {error && !results.length ? (
          <div role="alert" className="panel px-6 py-12 text-center">
            <h1 className="text-xl font-semibold text-slate-900">We couldn’t finish this search</h1>
            <p className="mt-2 mb-5 text-[15px] text-slate-600">{error}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn btn-primary">Try again</button>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div>
                <h1 className="text-2xl leading-8 font-bold text-navy tracking-tight">{originName} to {place}</h1>
                <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
                  {isLoading && <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-300 border-t-brand animate-spin" aria-hidden="true" />}
                  {isLoading
                    ? results.length ? `${results.length} found so far, still searching` : 'Searching airlines for the lowest fares'
                    : `${results.length} flight${results.length !== 1 ? 's' : ''}`}
                </p>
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

            {!isLoading && results.length > 0 && results.every((r) => r.dataSource === 'demo') && (
              <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
                These are sample prices, not live fares.
              </p>
            )}

            {error && (
              <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
                Search stopped early, so there may be other fares.
                <button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn btn-secondary btn-sm">Try again</button>
              </div>
            )}

            {incomplete && (
              <p className="mb-4 text-sm text-slate-700">Some dates couldn’t be checked, so there may be other fares.</p>
            )}

            {showMap && results.length > 0 && (
              <div className="mb-4"><DestinationMap results={results} origin={origin} cabinClass={cabinClass} travelers={travelers} /></div>
            )}

            <ResultsGrid key={query} results={results} isLoading={isLoading} cabinClass={cabinClass} travelers={travelers} tripType={tripType} />
          </>
        )}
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
      <div className="bg-white border-b border-slate-200 h-[69px] lg:h-[125px]" />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 py-6">
        <div className="mb-4 h-[100px] sm:h-[52px]">
          <h1 className="text-2xl leading-8 font-bold text-navy tracking-tight">Searching for flights</h1>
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
