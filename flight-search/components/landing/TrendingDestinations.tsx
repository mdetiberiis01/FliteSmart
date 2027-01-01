'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pause, Play } from 'lucide-react';
import type { FlightSegment } from '@/types/search';
import type { PhotoCity } from '@/lib/city-photos';
import { CitySlideshow } from '@/components/landing/CitySlideshow';
import { formatPrice } from '@/lib/utils/format-price';
import { hasBookingPartner } from '@/lib/booking/booking-link';

function formatDateRange(departure?: string, returnDate?: string): string | null {
  if (!departure) return null;
  const fmt = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (!returnDate) return fmt(departure);
  const sameMonth = departure.slice(0, 7) === returnDate.slice(0, 7);
  return `${fmt(departure)} – ${sameMonth ? Number(returnDate.slice(8)) : fmt(returnDate)}`;
}

export interface TrendingDest {
  city: string;
  country: string;
  origin?: string;
  destination: string;
  destinationCode?: string;
  price?: number;
  tag?: string;
  bookingUrl?: string;
  segments?: FlightSegment[];
  aviasalesTicket?: string;
  departureDate?: string;
  returnDate?: string;
}

const STATIC_TRENDING: (TrendingDest & { city: PhotoCity })[] = [
  { city: 'Tokyo',     country: 'Japan',     destination: 'Tokyo' },
  { city: 'Bali',      country: 'Indonesia', destination: 'Bali' },
  { city: 'Paris',     country: 'France',    destination: 'Paris' },
  { city: 'Barcelona', country: 'Spain',     destination: 'Barcelona' },
  { city: 'London',    country: 'UK',        destination: 'London' },
  { city: 'Dubai',     country: 'UAE',       destination: 'Dubai' },
];

const SLIDE_MS = 5000;

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
function watchReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

interface Props {
  onSelect: (dest: TrendingDest) => void;
  origin?: string;
  originName?: string;
}

export function TrendingDestinations({ onSelect, origin, originName }: Props) {
  const [fetched, setFetched] = useState<{ origin?: string; originName?: string; destinations: TrendingDest[] } | null>(null);

  const reducedMotion = useSyncExternalStore(watchReducedMotion, () => window.matchMedia(REDUCED_MOTION).matches, () => false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = choice ?? !reducedMotion;
  const [tick, setTick] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  // One timer for every card, so they change together. It runs only while the cards are on screen.
  useEffect(() => {
    if (!playing || !listRef.current) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const observer = new IntersectionObserver((entries) => {
      clearInterval(timer);
      if (entries.at(-1)?.isIntersecting) timer = setInterval(() => { if (!document.hidden) setTick((t) => t + 1); }, SLIDE_MS);
    });
    observer.observe(listRef.current);
    return () => { observer.disconnect(); clearInterval(timer); };
  }, [playing]);

  useEffect(() => {
    let cancelled = false;
    const finish = (destinations: TrendingDest[], originName?: string) => {
      if (!cancelled) setFetched({ origin, originName, destinations });
    };
    // Without an airport, the server picks a big one near the visitor and says which.
    fetch(`/api/trending-flights${origin ? `?origin=${encodeURIComponent(origin)}` : ''}`)
      .then((r) => r.json())
      .then((data) => finish(data.destinations?.length >= 3 ? data.destinations : [], data.originName))
      .catch(() => finish([]));
    return () => { cancelled = true; };
  }, [origin]);

  const loading = !fetched || fetched.origin !== origin;
  const fares = loading ? [] : fetched.destinations;
  const destinations = fares.length ? fares : STATIC_TRENDING;
  const live = fares.length > 0;
  const guessedFrom = live && !origin ? fetched?.originName : undefined;

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-2xl font-bold text-navy tracking-tight">
          {live && origin ? `Low fares from ${originName || origin}` : 'Popular destinations'}
        </h2>
        <button type="button" onClick={() => setChoice(!playing)} className="btn btn-secondary btn-sm shrink-0">
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          {playing ? 'Pause photos' : 'Play photos'}
        </button>
      </div>
      <p className="mt-1 mb-5 text-[15px] text-slate-600">
        {live ? `Round trips ${guessedFrom ? `from ${guessedFrom} ` : ''}for one week. Prices were checked in the last few days and can change.` : 'Pick a city to see its cheapest dates.'}
        {guessedFrom && ' For fares from your airport, fill in “From” above.'}
        {live && hasBookingPartner() && ' Some open on Aviasales, where we may earn a commission if you book.'}
      </p>
      <ul ref={listRef} className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-6 md:gap-x-6" aria-busy={loading}>
        {destinations.map((dest) => (
          <li key={dest.city}>
            <button type="button" onClick={() => onSelect(dest)} className="group relative block w-full text-left rounded-xl">
              <CitySlideshow city={dest.city} tick={tick} playing={playing} />
              <span className="mt-2.5 block text-base font-semibold text-slate-900 group-hover:text-brand group-hover:underline underline-offset-2">{dest.city}</span>
              <span className="block text-sm text-slate-600">{dest.country}</span>
              {dest.price && (
                <span className="absolute left-1.5 top-1.5 md:left-2 md:top-2 z-20 rounded-lg bg-white px-2 py-1 md:px-2.5 md:py-1.5 shadow-sm">
                  <span className="block text-base md:text-lg leading-5 md:leading-5 font-bold text-navy tabular-nums">{formatPrice(dest.price)}</span>
                  <span className="block text-xs md:text-[13px] leading-4 md:leading-[18px] text-slate-700">{formatDateRange(dest.departureDate, dest.returnDate)}</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
