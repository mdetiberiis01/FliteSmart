'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { SearchForm } from '@/components/search/SearchForm';
import { TrendingDestinations, TrendingDest } from '@/components/landing/TrendingDestinations';
import { useSearchForm } from '@/hooks/useSearchForm';
import { getBookingLinks } from '@/lib/booking/booking-link';
import { useAuth } from '@/lib/auth-context';

const REASONS = [
  {
    title: 'See if the price is good',
    text: 'Fares come with a year of price history, so you can tell a real deal from a normal price.',
  },
  {
    title: 'Let the dates move',
    text: 'Search a season or the whole year. We check dates across it and show the cheapest we find each month.',
  },
  {
    title: 'Start without a destination',
    text: 'Search a region, or Anywhere, and compare fares to different cities side by side.',
  },
];

export default function Home() {
  const hook = useSearchForm();
  const { user, loading: authLoading } = useAuth();
  const homeAirport = user?.user_metadata?.home_airport as string | undefined;
  const homeAirportName = user?.user_metadata?.home_airport_name as string | undefined;
  const router = useRouter();
  const [needsOrigin, setNeedsOrigin] = useState(false);

  // Priority: typed origin > home airport (account) > geolocation
  // Wait for auth to finish loading before falling back to geo, so we
  // don't start a geo request for a user who actually has a home airport set.
  useEffect(() => {
    if (authLoading) return;                          // wait for auth to resolve
    if (homeAirport || hook.form.origin) return;      // already have an origin
    if (!('geolocation' in navigator)) return;

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(`/api/nearest-airport?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`);
          if (!res.ok) return;
          const data = await res.json();
          if (data.iataCode && !hook.form.origin) {
            hook.updateField('origin', data.iataCode);
            hook.updateField('originName', data.label || data.iataCode);
          }
        } catch {}
      },
      () => {} // permission denied — silently skip
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, homeAirport]);

  function handleTrendingSelect(dest: TrendingDest) {
    const origin = hook.form.origin;
    if (!origin) {
      hook.updateField('destination', dest.destination);
      hook.updateField('destinationLabel', dest.city);
      setNeedsOrigin(true);
      const input = document.querySelector<HTMLInputElement>('form[aria-label="Search flights"] input');
      input?.scrollIntoView({ block: 'center' });
      input?.focus({ preventScroll: true });
      return;
    }

    // Go straight to this exact fare
    if (dest.bookingUrl || dest.aviasalesTicket) {
      const { main } = getBookingLinks({
        origin,
        destination: dest.destinationCode ?? '',
        departureDate: dest.departureDate ?? '',
        returnDate: dest.returnDate,
        segments: dest.segments,
        aviasalesTicket: dest.aviasalesTicket,
      }, 'economy', 1, 'home');
      window.open(main.url, '_blank', 'noopener,noreferrer');
      return;
    }

    router.push(`/results?${new URLSearchParams({
      origin,
      originName: hook.form.originName || origin,
      destination: dest.destination,
      flexibility: 'anytime',
      tripType: hook.form.tripType ?? 'roundtrip',
      tripDays: String(hook.form.tripDays ?? 7),
      cabinClass: hook.form.cabinClass ?? 'economy',
      travelers: String(hook.form.travelers ?? 1),
    })}`);
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Nav activePage="flights" />

      <main className="flex-1">
        <section className="bg-navy">
          <div className="max-w-[1200px] mx-auto px-4 md:px-6 pt-10 md:pt-16 pb-10 md:pb-16">
            <h1 className="text-[32px] leading-[1.15] md:text-[44px] font-bold text-white tracking-[-0.025em] text-balance">
              Find the cheapest time to fly
            </h1>
            <p className="mt-3 mb-7 text-base md:text-lg text-slate-200">
              Search flexible dates and see how each fare compares with the past year.
            </p>
            <div className="bg-white rounded-xl p-3 md:p-4">
              <SearchForm hook={hook} />
              {needsOrigin && !hook.form.origin && (
                <p role="status" className="mt-2 text-sm font-medium text-slate-700">Now add where you’re flying from.</p>
              )}
            </div>
          </div>
        </section>

        <section className="max-w-[1200px] mx-auto px-4 md:px-6 py-10 md:py-14">
          <TrendingDestinations
            onSelect={handleTrendingSelect}
            origin={hook.form.origin || homeAirport}
            originName={hook.form.originName || homeAirportName || hook.form.origin || homeAirport}
          />
        </section>

        <section className="border-t border-slate-200">
          <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-10 md:py-14 grid gap-8 md:grid-cols-3 md:gap-12">
            {REASONS.map((r) => (
              <div key={r.title}>
                <h2 className="text-lg font-semibold text-navy">{r.title}</h2>
                <p className="mt-1.5 text-[15px] leading-6 text-slate-600">{r.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="max-w-[1200px] mx-auto px-4 md:px-6 pb-12 md:pb-16">
          <div className="rounded-xl bg-brand-50 px-5 py-6 md:px-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <h2 className="text-xl font-semibold text-navy">Not ready to book?</h2>
              <p className="mt-1 text-[15px] text-slate-700">Set the price you’d pay and we’ll email you when a fare drops below it.</p>
            </div>
            <Link href="/alerts" className="btn btn-primary self-start md:self-auto">Create a price alert</Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
