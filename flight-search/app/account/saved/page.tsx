'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bookmark, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AccountShell } from '@/components/account/AccountShell';
import { FlightLegs } from '@/components/results/FlightLegs';
import { useReturnLeg } from '@/hooks/useReturnLeg';
import { useSavedFlights } from '@/hooks/useSavedFlights';
import { getBookingLinks, hasBookingPartner } from '@/lib/booking/booking-link';
import { alertHref, hasDeparted, priceCheckHref } from '@/lib/saved-flights/links';
import { SavedFlightsUnavailableError, toSearchResult, type SavedFlight } from '@/lib/supabase/saved-flights';
import { formatPrice } from '@/lib/utils/format-price';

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
              {hasBookingPartner() && ' We may earn a commission when you book on Aviasales.'}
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
            className="choice"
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

function SavedCard({ flight, onRemove, departed = false }: {
  flight: SavedFlight;
  onRemove: (flight: SavedFlight) => void;
  departed?: boolean;
}) {
  const result = toSearchResult(flight);
  // Shows the return flight if it was known when saved. There is no token, so nothing is looked up.
  const returnState = useReturnLeg(result, flight.cabin_class);
  const { main, compare } = getBookingLinks(result, flight.cabin_class, flight.travelers, 'saved');
  const place = result.destinationCity || flight.destination;
  const checkHref = departed ? null : priceCheckHref(flight);
  const setAlertHref = departed ? null : alertHref(flight);
  const details = [
    CABINS[flight.cabin_class] ?? flight.cabin_class,
    flight.travelers === 1 ? '1 traveler' : `${flight.travelers} travelers`,
    flight.return_date ? 'round trip' : 'one way',
  ].join(' · ');

  return (
    <li className="panel">
      <div className="flex flex-col sm:flex-row">
        <div className="min-w-0 flex-1 p-4 sm:p-5">
          <h3 className="mb-3 text-[15px] text-slate-600">
            <span className="font-semibold text-slate-900">{place}</span>
            {result.destinationCountry && `, ${result.destinationCountry}`}
          </h3>
          <FlightLegs result={result} returnState={returnState} oneWay={!flight.return_date} />
        </div>
        <div className="border-t border-slate-200 p-4 sm:w-48 sm:border-l sm:border-t-0 sm:p-5">
          <p className={`text-2xl font-bold leading-8 tabular-nums ${departed ? 'text-slate-500' : 'text-slate-900'}`}>
            {formatPrice(flight.price, result.currency)}
          </p>
          <p className="text-[13px] leading-5 text-slate-600">
            per person
          </p>
          <p className="text-[13px] leading-5 text-slate-600">
            Saved {new Date(flight.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </p>
          <p className="mt-2 text-[13px] leading-5 text-slate-600">{details}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">
        {!departed && (
          <a
            href={main.url}
            target="_blank"
            rel={main.isPartner ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}
            aria-label={`View flight to ${place} on ${main.siteName}`}
            className="btn btn-primary btn-sm"
          >
            View on {main.siteName}
          </a>
        )}
        {!departed && compare && (
          <a
            href={compare.url}
            target="_blank"
            rel="sponsored noopener noreferrer"
            aria-label={`Compare flights to ${place} on ${compare.siteName}`}
            className="btn btn-secondary btn-sm"
          >
            Compare on {compare.siteName}
          </a>
        )}
        {checkHref && <Link href={checkHref} className="btn btn-secondary btn-sm">Check price now</Link>}
        {setAlertHref && <Link href={setAlertHref} className="btn btn-secondary btn-sm">Set price alert</Link>}
        <button
          type="button"
          onClick={() => onRemove(flight)}
          aria-label={`Remove flight to ${place}`}
          title="Remove"
          className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-red-700"
        >
          <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
