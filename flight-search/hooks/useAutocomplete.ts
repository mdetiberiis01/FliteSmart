'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

export interface AutocompleteItem {
  iataCode: string;
  name: string;
  cityName: string;
  countryName: string;
  detailedName: string;
  subType: string;
  category: 'airport' | 'city' | 'region';
  score: number;
}

/** 'stay' finds cities, towns and areas for hotels. The others find airports. */
export type PlaceType = 'origin' | 'destination' | 'stay';

export async function fetchPlaces(q: string, type: PlaceType, signal?: AbortSignal): Promise<AutocompleteItem[]> {
  const res = await fetch(`/api/autocomplete?q=${encodeURIComponent(q)}&type=${type}`, { signal });
  if (!res.ok) throw new Error('Autocomplete failed');
  return res.json();
}

export function useAutocomplete(type: PlaceType = 'origin') {
  const [query, setQuery] = useState('');
  // Kept with the text they answer, because they arrive after more has been typed.
  const [answer, setAnswer] = useState<{ query: string; items: AutocompleteItem[] }>({ query: '', items: [] });
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(async (q: string) => {
    if (q.trim().length < 2) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const items = await fetchPlaces(q, type, controller.signal).catch(() => []);
    if (!controller.signal.aborted) setAnswer({ query: q, items });
  }, [type]);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => search(query), 300);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query, search]);

  const isLoading = query.trim().length >= 2 && answer.query !== query;
  const lookUp = (q: string) => fetchPlaces(q, type).catch(() => []);
  return { query, setQuery, results: isLoading ? [] : answer.items, isLoading, lookUp };
}
