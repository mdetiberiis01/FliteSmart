'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pause, Play } from 'lucide-react';
import type { FlightSegment } from '@/types/search';
import type { PhotoCity } from '@/lib/city-photos';
import { CitySlideshow } from '@/components/landing/CitySlideshow';
import { hasBookingPartner } from '@/lib/booking/booking-link';

function formatDateRange(departure?: string, returnDate?: string): string | null {
  if (!departure) return null;
  const fmt = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return returnDate ? `${fmt(departure)} – ${fmt(returnDate)}` : fmt(departure);
}

export interface TrendingDest {
  city: string;
  country: string;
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
  const [fetched, setFetched] = useState<{ origin: string; destinations: TrendingDest[] } | null>(null);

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
    if (!origin) return;
    let cancelled = false;
    const finish = (destinations: TrendingDest[]) => { if (!cancelled) setFetched({ origin, destinations }); };
    fetch(`/api/trending-flights?origin=${encodeURIComponent(origin)}`)
      .then((r) => r.json())
      .then((data) => finish(data.destinations?.length >= 3 ? data.destinations : []))
      .catch(() => finish([]));
    return () => { cancelled = true; };
  }, [origin]);

  const loading = Boolean(origin) && fetched?.origin !== origin;
  const fares = fetched && fetched.origin === origin ? fetched.destinations : [];
  const destinations = fares.length ? fares : STATIC_TRENDING;
  const live = fares.length > 0;

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-2xl font-bold text-navy tracking-tight">
          {live ? `Low fares from ${originName || origin}` : 'Popular destinations'}
        </h2>
        <button type="button" onClick={() => setChoice(!playing)} className="btn btn-secondary btn-sm shrink-0">
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          {playing ? 'Pause photos' : 'Play photos'}
        </button>
      </div>
      <p className="mt-1 mb-5 text-[15px] text-slate-600">
        {live ? 'Round trips for one week. Prices were checked in the last few days and can change.' : 'Pick a city to see its cheapest dates.'}
        {live && hasBookingPartner() && ' Some open on Aviasales, where we may earn a commission if you book.'}
      </p>
      <ul ref={listRef} className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-6 md:gap-x-6" aria-busy={loading}>
        {destinations.map((dest) => (
          <li key={dest.city}>
            <button type="button" onClick={() => onSelect(dest)} className="group block w-full text-left rounded-xl">
              <CitySlideshow city={dest.city} tick={tick} playing={playing} />
              <span className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-base font-semibold text-slate-900 group-hover:text-brand group-hover:underline underline-offset-2">{dest.city}</span>
                {dest.price && <span className="text-base font-semibold text-slate-900 tabular-nums">${dest.price}</span>}
              </span>
              <span className="block text-sm text-slate-600">
                {formatDateRange(dest.departureDate, dest.returnDate) ?? dest.country}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
