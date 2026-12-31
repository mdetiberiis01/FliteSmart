'use client';

import { useState, useEffect } from 'react';
import { SearchParams } from '@/types/search';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

export function useSearchForm(initial?: Partial<SearchParams>) {
  const router = useRouter();
  const { user } = useAuth();
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<SearchParams>({
    origin: '',
    originName: '',
    destination: '',
    flexibility: 'anytime',
    tripDays: 7,
    tripType: 'roundtrip',
    travelers: 1,
    cabinClass: 'economy',
    ...initial,
  });

  // Auto-fill origin from home airport when user loads (only if origin is still empty)
  useEffect(() => {
    const homeAirport = user?.user_metadata?.home_airport as string | undefined;
    const homeAirportName = user?.user_metadata?.home_airport_name as string | undefined;
    if (homeAirport) {
      setForm((prev) =>
        prev.origin ? prev : { ...prev, origin: homeAirport, originName: homeAirportName ?? homeAirport }
      );
    }
  }, [user]);

  function updateField<K extends keyof SearchParams>(key: K, value: SearchParams[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.origin || !form.destination) {
      setError(!form.origin && !form.destination ? 'Enter where you’re flying from and to.' : !form.origin ? 'Enter where you’re flying from.' : 'Enter where you’re flying to.');
      return;
    }
    if (form.flexibility === 'custom' && (!form.customDateStart || !form.customDateEnd)) {
      setError(form.customDateStart ? 'Pick the latest day you could leave.' : 'Pick when you want to leave.');
      return;
    }

    setError(null);

    // Navigate to results page with search params
    const params = new URLSearchParams({
      origin: form.origin,
      originName: form.originName || form.origin,
      destination: form.destination,
      ...(form.destinationLabel && { destinationLabel: form.destinationLabel }),
      flexibility: form.flexibility,
      tripType: form.tripType ?? 'roundtrip',
      tripDays: String(form.tripDays ?? 7),
      cabinClass: form.cabinClass ?? 'economy',
      travelers: String(form.travelers ?? 1),
      ...(form.flexibility === 'custom' && { customDateStart: form.customDateStart!, customDateEnd: form.customDateEnd! }),
    });

    router.push(`/results?${params.toString()}`);
  }

  return { form, updateField, handleSubmit, error };
}
