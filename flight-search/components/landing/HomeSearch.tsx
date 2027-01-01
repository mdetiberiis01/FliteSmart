'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SearchForm } from '@/components/search/SearchForm';
import { Hero } from '@/components/landing/Hero';
import { BestDeals } from '@/components/landing/BestDeals';
import { TrendingDestinations, TrendingDest } from '@/components/landing/TrendingDestinations';
import { useSearchForm } from '@/hooks/useSearchForm';
import { getBookingLinks } from '@/lib/booking/booking-link';
import { useAuth } from '@/lib/auth-context';

/** The search form, and the fares below it that follow the airport chosen in it. */
export function HomeSearch() {
  const hook = useSearchForm();
  const { user } = useAuth();
  const homeAirport = user?.user_metadata?.home_airport as string | undefined;
  const homeAirportName = user?.user_metadata?.home_airport_name as string | undefined;
  const router = useRouter();
  const [needsOrigin, setNeedsOrigin] = useState(false);

  function handleTrendingSelect(dest: TrendingDest) {
    // Go straight to this exact fare
    if (dest.origin && (dest.bookingUrl || dest.aviasalesTicket)) {
      const { main } = getBookingLinks({
        origin: dest.origin,
        destination: dest.destinationCode ?? '',
        departureDate: dest.departureDate ?? '',
        returnDate: dest.returnDate,
        segments: dest.segments,
        aviasalesTicket: dest.aviasalesTicket,
      }, 'economy', 1, 'home');
      window.open(main.url, '_blank', 'noopener,noreferrer');
      return;
    }

    const origin = hook.form.origin;
    if (!origin) {
      hook.updateField('destination', dest.destination);
      hook.updateField('destinationLabel', dest.city);
      setNeedsOrigin(true);
      hook.updateField('mode', 'flights');
      // Waits for the field, which a hotel search doesn't show.
      requestAnimationFrame(() => {
        const input = document.querySelector<HTMLInputElement>('form[aria-label="Search flights"] input');
        input?.scrollIntoView({ block: 'center' });
        input?.focus({ preventScroll: true });
      });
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

  const origin = hook.form.origin || homeAirport;
  const originName = hook.form.originName || homeAirportName || origin;

  return (
    <>
      <Hero>
        <SearchForm hook={hook} />
        {needsOrigin && !hook.form.origin && hook.form.mode !== 'hotels' && (
          <p role="status" className="mt-2 text-sm font-medium text-slate-700">Now add where you’re flying from.</p>
        )}
      </Hero>

      <section className="max-w-[1200px] mx-auto px-4 md:px-6 py-10 md:py-14">
        <TrendingDestinations onSelect={handleTrendingSelect} origin={origin} originName={originName} />
      </section>

      <BestDeals origin={origin} originName={originName} />
    </>
  );
}
