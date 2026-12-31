'use client';

import { useEffect, useState } from 'react';
import type { FlightSegment } from '@/types/search';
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
  photo: string;
  tag?: string;
  bookingUrl?: string;
  segments?: FlightSegment[];
  aviasalesTicket?: string;
  departureDate?: string;
  returnDate?: string;
}

const STATIC_TRENDING: TrendingDest[] = [
  { city: 'Tokyo',     country: 'Japan',     destination: 'Tokyo', photo: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=800&q=75' },
  { city: 'Bali',      country: 'Indonesia', destination: 'Bali', photo: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800&q=75' },
  { city: 'Paris',     country: 'France',    destination: 'Paris', photo: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800&q=75' },
  { city: 'Barcelona', country: 'Spain',     destination: 'Barcelona', photo: 'https://images.unsplash.com/photo-1539037116277-4db20889f2d4?w=800&q=75' },
  { city: 'London',    country: 'UK',        destination: 'London', photo: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=800&q=75' },
  { city: 'Dubai',     country: 'UAE',       destination: 'Dubai', photo: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=800&q=75' },
];

interface Props {
  onSelect: (dest: TrendingDest) => void;
  origin?: string;
  originName?: string;
}

export function TrendingDestinations({ onSelect, origin, originName }: Props) {
  const [fetched, setFetched] = useState<{ origin: string; destinations: TrendingDest[] } | null>(null);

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
      <h2 className="text-2xl font-bold text-navy tracking-tight">
        {live ? `Low fares from ${originName || origin}` : 'Popular destinations'}
      </h2>
      <p className="mt-1 mb-5 text-[15px] text-slate-600">
        {live ? 'Round trips for one week. Prices were checked in the last few days and can change.' : 'Pick a city to see its cheapest dates.'}
        {live && hasBookingPartner() && ' Some open on Aviasales, where we may earn a commission if you book.'}
      </p>
      <ul className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-6 md:gap-x-6" aria-busy={loading}>
        {destinations.map((dest) => (
          <li key={dest.city}>
            <button type="button" onClick={() => onSelect(dest)} className="group block w-full text-left rounded-xl">
              <span className="block aspect-[3/2] rounded-xl overflow-hidden bg-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={dest.photo} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} className="w-full h-full object-cover" />
              </span>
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
