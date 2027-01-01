'use client';

import { useEffect, useRef, useState } from 'react';
import { getBookingLinks, hasBookingPartner } from '@/lib/booking/booking-link';
import { formatDay, formatTrip, stopsLabel } from '@/lib/utils/format-date';
import { formatPrice } from '@/lib/utils/format-price';
import type { Deal } from '@/types/deals';

/** Fares well below other dates on the same route. Loaded when someone scrolls near them, and left out if there are too few. */
export function BestDeals({ origin, originName }: { origin?: string; originName?: string }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [found, setFound] = useState<{ origin?: string; originName?: string; deals: Deal[] } | null>(null);

  useEffect(() => {
    if (near || !sectionRef.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setNear(true);
    }, { rootMargin: '800px' });
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    fetch(`/api/deals${origin ? `?origin=${encodeURIComponent(origin)}` : ''}`)
      .then((r) => r.json())
      .catch(() => ({}))
      .then((data) => { if (!cancelled) setFound({ origin, originName: data.originName, deals: data.deals ?? [] }); });
    return () => { cancelled = true; };
  }, [near, origin]);

  const loading = !found || found.origin !== origin;
  if (!loading && found.deals.length === 0) return null;
  const from = origin ? originName : found?.originName;

  return (
    <section ref={sectionRef} aria-busy={loading} className="max-w-[1200px] mx-auto px-4 md:px-6 pb-12 md:pb-16">
      <h2 className="text-2xl font-bold text-navy tracking-tight">Best recent deals{from && ` from ${from}`}</h2>
      <p className="mt-1 mb-5 text-[15px] text-slate-600">
        Round trips that cost much less than other dates on the same route.
        {hasBookingPartner() && ' Some open on Aviasales, where we may earn a commission if you book.'}
      </p>
      <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {loading
          ? Array.from({ length: 4 }, (_, i) => <li key={i} className="h-[188px] rounded-xl bg-slate-100" />)
          : found.deals.map((deal) => <DealCard key={deal.destination} deal={deal} />)}
      </ul>
    </section>
  );
}

function DealCard({ deal }: { deal: Deal }) {
  const { main } = getBookingLinks(deal, 'economy', 1, 'home');
  return (
    <li>
      <a href={main.url} target="_blank" rel="noopener noreferrer" className="panel group flex h-full flex-col p-4 hover:border-slate-400 transition-colors">
        <span className="font-semibold text-slate-900 group-hover:text-brand group-hover:underline underline-offset-2">{deal.city}</span>
        <span className="text-sm text-slate-600">{formatTrip(deal.departureDate, deal.returnDate)}</span>
        <span className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-2xl leading-8 font-bold text-navy tabular-nums">{formatPrice(deal.price)}</span>
          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[13px] leading-5 font-semibold text-emerald-800">{deal.percentBelow}% below typical</span>
        </span>
        <span className="text-sm text-slate-600">Other dates: about {formatPrice(deal.typicalPrice)}</span>
        <span className="mt-3 border-t border-slate-200 pt-3 text-[13px] leading-5 text-slate-600">
          <span className="block">{deal.airline}, {stopsLabel(deal.stops)}</span>
          <span className="block">Found {formatDay(deal.foundOn)} on {main.siteName}</span>
        </span>
      </a>
    </li>
  );
}
