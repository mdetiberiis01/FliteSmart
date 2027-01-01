'use client';

import { useState, useMemo } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { formatDuration, formatPrice } from '@/lib/utils/format-price';
import { SearchResult } from '@/types/search';
import { hasBookingPartner } from '@/lib/booking/booking-link';
import { FlightCard } from './FlightCard';
import { FlightRow } from './FlightRow';
import { SortFilterBar, SortKey, SortTab, ViewMode } from './SortFilterBar';
import { FlightRowSkeleton } from './FlightCardSkeleton';
import { FilterPanel, Filters, defaultFilters, isFilterActive } from './FilterPanel';

function parseDurationMinutes(iso: string): number {
  const h = parseInt(iso.match(/(\d+)H/)?.[1] ?? '0');
  const m = parseInt(iso.match(/(\d+)M/)?.[1] ?? '0');
  return h * 60 + m;
}

const DEAL_ORDER: Record<string, number> = { great: 0, good: 1, fair: 2, 'above-average': 3, unknown: 4 };

function sortResults(results: SearchResult[], sortBy: SortKey): SearchResult[] {
  return [...results].sort((a, b) => {
    const byPrice = a.price - b.price;
    if (sortBy === 'date') return a.departureDate.localeCompare(b.departureDate) || byPrice;
    if (sortBy === 'duration') return parseDurationMinutes(a.duration) - parseDurationMinutes(b.duration) || byPrice;
    if (sortBy === 'stops') return a.stops - b.stops || byPrice;
    if (sortBy === 'deal') {
      return (DEAL_ORDER[a.dealRating] ?? 4) - (DEAL_ORDER[b.dealRating] ?? 4)
        || (a.dealPercent ?? Infinity) - (b.dealPercent ?? Infinity)
        || byPrice;
    }
    return byPrice;
  });
}

function sortTabs(results: SearchResult[]): SortTab[] {
  const hint = (key: SortKey) => {
    const top = sortResults(results, key)[0];
    return top ? `${formatPrice(top.price)} · ${formatDuration(top.duration)}` : '–';
  };
  return [
    { key: 'price', label: 'Cheapest', hint: hint('price') },
    { key: 'deal', label: 'Best deal', hint: hint('deal') },
    { key: 'duration', label: 'Quickest', hint: hint('duration') },
  ];
}

interface Props {
  results: SearchResult[];
  isLoading: boolean;
  cabinClass?: string;
  travelers?: number;
  tripType?: 'roundtrip' | 'oneway';
}

export function ResultsGrid({ results, isLoading, cabinClass = 'economy', travelers = 1, tripType = 'roundtrip' }: Props) {
  const [sortBy, setSortBy] = useState<SortKey>('price');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const matching = useMemo(() => {
    let filtered = results;

    if (filters.stops.length > 0) {
      filtered = filtered.filter(r => filters.stops.includes(Math.min(r.stops, 2)));
    }
    if (filters.maxPrice !== Infinity) {
      filtered = filtered.filter(r => r.price <= filters.maxPrice);
    }
    if (filters.maxDurationMin !== Infinity) {
      filtered = filtered.filter(r => parseDurationMinutes(r.duration) <= filters.maxDurationMin);
    }
    if (filters.depTimeFrom !== 0 || filters.depTimeTo !== 23) {
      filtered = filtered.filter(r =>
        r.departureHour !== undefined
          ? r.departureHour >= filters.depTimeFrom && r.departureHour <= filters.depTimeTo
          : true
      );
    }
    if (filters.arrTimeFrom !== 0 || filters.arrTimeTo !== 23) {
      filtered = filtered.filter(r =>
        r.arrivalHour !== undefined
          ? r.arrivalHour >= filters.arrTimeFrom && r.arrivalHour <= filters.arrTimeTo
          : true
      );
    }
    if (filters.airlines.length > 0) {
      filtered = filtered.filter(r => filters.airlines.includes(r.airlineCode));
    }

    return filtered;
  }, [results, filters]);

  const sorted = useMemo(() => sortResults(matching, sortBy), [matching, sortBy]);

  const filterActive = isFilterActive(filters);
  const hiddenCount = results.length - matching.length;

  if (!results.length) {
    if (isLoading) {
      return (
        <div className="lg:grid lg:grid-cols-[250px_1fr] gap-6" role="status" aria-label="Searching for flights">
          <div className="hidden lg:block panel h-[520px] animate-pulse" aria-hidden="true" />
          <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <FlightRowSkeleton key={i} />)}</div>
        </div>
      );
    }
    return (
      <div className="panel px-6 py-12 text-center">
        <h2 className="text-xl font-semibold text-slate-900">No flights found</h2>
        <p className="mt-2 text-[15px] text-slate-600">Change your dates or destination in the search bar above. “Anytime” finds the most fares.</p>
      </div>
    );
  }

  const panel = <FilterPanel results={results} filters={filters} onChange={setFilters} />;
  const Result = viewMode === 'tiles' ? FlightCard : FlightRow;

  return (
    <div className="lg:grid lg:grid-cols-[250px_1fr] gap-6 items-start">
      <aside aria-label="Filters" className="hidden lg:block panel px-4 pt-4">{panel}</aside>

      <div className="min-w-0">
        <div className="flex gap-2 mb-3 lg:hidden">
          <button type="button" onClick={() => setFiltersOpen(true)} className="btn btn-secondary flex-1">
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            Filters{filterActive ? ' (on)' : ''}
          </button>
          <select
            aria-label="Sort by"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="field flex-1 font-semibold sm:hidden"
          >
            <option value="price">Cheapest</option>
            <option value="deal">Best deal</option>
            <option value="duration">Quickest</option>
            <option value="date">Soonest</option>
            <option value="stops">Fewest stops</option>
          </select>
        </div>

        <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
          <DialogContent aria-describedby={undefined} className="top-0 left-0 translate-x-0 translate-y-0 w-full max-w-none sm:max-w-sm h-dvh rounded-none flex flex-col gap-0 p-0">
            <DialogTitle className="sr-only">Filters</DialogTitle>
            <div className="flex-1 overflow-y-auto px-5 pt-12">{panel}</div>
            <div className="p-4 border-t border-slate-200">
              <button type="button" onClick={() => setFiltersOpen(false)} className="btn btn-primary w-full">
                Show {matching.length} flight{matching.length !== 1 ? 's' : ''}
              </button>
            </div>
          </DialogContent>
        </Dialog>

        <div className="hidden sm:block">
          <SortFilterBar tabs={sortTabs(matching)} sortBy={sortBy} onSortChange={setSortBy} viewMode={viewMode} onViewModeChange={setViewMode} />
        </div>

        {hiddenCount > 0 && (
          <p className="mb-3 text-sm text-slate-600">
            Showing {matching.length} of {results.length} flights.{' '}
            <button type="button" onClick={() => setFilters(defaultFilters)} className="link">Clear filters</button>
          </p>
        )}

        {matching.length === 0 ? (
          <div className="panel px-6 py-10 text-center text-[15px] text-slate-700">No flights match these filters.</div>
        ) : (
          <div className={viewMode === 'tiles' ? 'grid md:grid-cols-2 gap-3' : 'space-y-3'}>
            {sorted.map((result) => (
              <Result key={result.id} result={result} cabinClass={cabinClass} travelers={travelers} tripType={tripType} />
            ))}
          </div>
        )}

        <p className="mt-4 text-[13px] leading-5 text-slate-600">
          {hasBookingPartner() && 'We may earn a commission when you book on Aviasales. It doesn’t change the order of results. '}
          Prices can change before you book. Deal ratings compare each fare with the lowest price Google Flights has shown for the same trip in about the last 60 days. Fares from Aviasales were seen today or yesterday and aren’t rated.
        </p>
      </div>
    </div>
  );
}
