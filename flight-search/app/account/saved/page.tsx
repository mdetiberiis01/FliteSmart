'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bookmark, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AccountShell } from '@/components/account/AccountShell';
import { AirlineLogo } from '@/components/results/AirlineLogo';
import { useSavedFlights } from '@/hooks/useSavedFlights';
import { alertHref, bookingHref, hasDeparted, priceCheckHref } from '@/lib/saved-flights/links';
import { SavedFlightsUnavailableError, type SavedFlight } from '@/lib/supabase/saved-flights';
import { formatDuration, formatPrice } from '@/lib/utils/format-price';

type SortKey = 'saved' | 'price' | 'departure';

const SORTS: Record<SortKey, { label: string; compare: (a: SavedFlight, b: SavedFlight) => number }> = {
  saved: { label: 'Recently saved', compare: (a, b) => b.created_at.localeCompare(a.created_at) },
  price: { label: 'Lowest price', compare: (a, b) => a.price - b.price },
  departure: { label: 'Soonest departure', compare: (a, b) => a.departure_date.localeCompare(b.departure_date) },
};

const CABINS: Record<string, string> = {
  economy: 'Economy', premium_economy: 'Premium economy', business: 'Business', first: 'First',
};

export default function SavedPage() {
  const router = useRouter();
  const { flights, status, error, signedIn, authLoading, add, remove, retry } = useSavedFlights();
  const [sort, setSort] = useState<SortKey>('saved');

  useEffect(() => {
    if (!authLoading && !signedIn) router.push('/login?next=/account/saved');
  }, [authLoading, signedIn, router]);

  const { upcoming, departed } = useMemo(() => {
    const sorted = [...flights].sort(SORTS[sort].compare);
    return {
      upcoming: sorted.filter((f) => !hasDeparted(f)),
      departed: sorted.filter((f) => hasDeparted(f)),
    };
  }, [flights, sort]);

  async function handleRemove(flight: SavedFlight) {
    try {
      await remove(flight.flight_key);
      const { flight_key, origin, destination, departure_date, return_date, price, cabin_class, travelers, details } = flight;
      toast('Removed from saved flights', {
        action: {
          label: 'Undo',
          onClick: () => {
            add({ flight_key, origin, destination, departure_date, return_date, price, cabin_class, travelers, details })
              .catch(() => toast.error('Could not restore the flight'));
          },
        },
      });
    } catch {
      toast.error('Could not remove the flight');
    }
  }

  let body: React.ReactNode;
  if (status === 'error') {
    const unavailable = error instanceof SavedFlightsUnavailableError;
    body = (
      <div className="panel p-10 text-center">
        <p className="font-semibold text-slate-900">
          {unavailable ? error.message : 'We could not load your saved flights'}
        </p>
        {!unavailable && (
          <button type="button" onClick={retry} className="btn btn-secondary mt-5">Try again</button>
        )}
      </div>
    );
  } else if (status !== 'ready') {
    body = (
      <div className="space-y-3" role="status" aria-label="Loading saved flights">
        {[1, 2, 3].map((i) => <div key={i} className="panel h-32 animate-pulse" />)}
      </div>
    );
  } else if (flights.length === 0) {
    body = (
      <div className="panel p-10 text-center">
        <Bookmark className="mx-auto mb-4 h-7 w-7 text-slate-500" strokeWidth={1.75} aria-hidden="true" />
        <p className="font-semibold text-slate-900">No saved flights yet</p>
        <p className="mx-auto mt-1 max-w-sm text-[15px] text-slate-600">
          Select the bookmark on any search result to keep it here and compare it later.
        </p>
        <Link href="/" className="btn btn-primary mt-6">Search flights</Link>
      </div>
    );
  } else {
    body = (
      <div className="space-y-8">
        {upcoming.length > 0 && (
          <section>
            <p className="mb-3 text-sm text-slate-600">
              Prices are from the day you saved each flight and may have changed.
            </p>
            <ul className="space-y-3">
              {upcoming.map((f) => <SavedCard key={f.flight_key} flight={f} onRemove={handleRemove} />)}
            </ul>
          </section>
        )}
        {departed.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-semibold text-slate-900">Departed</h2>
            <ul className="space-y-3">
              {departed.map((f) => <SavedCard key={f.flight_key} flight={f} onRemove={handleRemove} departed />)}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <AccountShell
      title="Saved flights"
      action={flights.length > 1 ? (
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <span className="hidden sm:inline">Sort by</span>
          <select
            aria-label="Sort saved flights"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-brand"
          >
            {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      ) : undefined}
    >
      {body}
    </AccountShell>
  );
}

function formatDate(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  });
}

function formatHour(hour: number): string {
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
}

function SavedCard({ flight, onRemove, departed = false }: {
  flight: SavedFlight;
  onRemove: (flight: SavedFlight) => void;
  departed?: boolean;
}) {
  const { details } = flight;
  const place = details.destinationCity || flight.destination;
  const checkHref = departed ? null : priceCheckHref(flight);
  const setAlertHref = departed ? null : alertHref(flight);
  const facts = [
    details.stops === 0 ? 'Nonstop' : `${details.stops} stop${details.stops > 1 ? 's' : ''}`,
    formatDuration(details.duration),
    CABINS[flight.cabin_class] ?? flight.cabin_class,
    flight.travelers > 1 ? `${flight.travelers} travelers` : null,
  ].filter(Boolean).join(' · ');
  const times = details.departureHour != null && details.arrivalHour != null
    ? `, about ${formatHour(details.departureHour)} to ${formatHour(details.arrivalHour)}`
    : '';

  return (
    <li className="panel p-4 sm:p-5">
      <div className="flex items-start gap-3 sm:gap-4">
        <AirlineLogo code={details.airlineCode} size={40} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-slate-900">
            {place} <span className="font-normal text-slate-600">{flight.origin} to {flight.destination}</span>
          </h3>
          <p className="mt-1 text-sm text-slate-700">Departs {formatDate(flight.departure_date)}{times}</p>
          <p className="text-sm text-slate-700">
            {flight.return_date ? `Returns ${formatDate(flight.return_date)}` : 'One way'}
          </p>
          <p className="mt-1 text-sm text-slate-600">{[details.airline, facts].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-xl font-bold tabular-nums ${departed ? 'text-slate-500' : 'text-slate-900'}`}>
            {formatPrice(flight.price, details.currency)}
          </p>
          <p className="text-xs text-slate-600">per person</p>
          <p className="text-xs text-slate-600">
            saved {new Date(flight.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
        {!departed && (
          <a href={bookingHref(flight)} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
            View on Google Flights
          </a>
        )}
        {checkHref && <Link href={checkHref} className="btn btn-secondary btn-sm">Check price now</Link>}
        {setAlertHref && <Link href={setAlertHref} className="btn btn-secondary btn-sm">Set price alert</Link>}
        <button
          type="button"
          onClick={() => onRemove(flight)}
          aria-label={`Remove flight to ${place}`}
          title="Remove"
          className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-600"
        >
          <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
