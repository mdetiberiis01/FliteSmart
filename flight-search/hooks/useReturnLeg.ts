'use client';

import { useState } from 'react';
import { authHeader } from '@/lib/supabase/auth-header';
import type { LimitReached } from '@/types/limits';
import { FlightLeg, SearchResult } from '@/types/search';

interface Found {
  returnLeg: FlightLeg;
  /** Full round-trip price with this return flight, which can differ from the search result's. */
  price: number;
}

// Outlives the card, so switching between list and tile view keeps a return flight on screen.
const found = new Map<string, Found>();

/**
 * The real return flight for a search result. Some providers include it; for the rest,
 * `load` looks it up. Each lookup is a paid search, so call it only when someone asks.
 */
export function useReturnLeg(result: SearchResult, cabinClass = 'economy') {
  const token = result.departureToken;
  // Tied to the token, so a card reused for another flight starts fresh.
  const [request, setRequest] = useState<{ token: string; status: 'loading' | 'error' | 'done'; limit?: LimitReached }>();
  const status = request && request.token === token ? request.status : 'idle';
  const loaded = token ? found.get(token) : undefined;

  async function load() {
    if (!token || loaded || status === 'loading') return;
    setRequest({ token, status: 'loading' });
    try {
      const res = await fetch('/api/search/return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...await authHeader() },
        body: JSON.stringify({
          origin: result.origin,
          destination: result.destination,
          departureDate: result.departureDate,
          returnDate: result.returnDate,
          departureToken: token,
          cabinClass,
        }),
      });
      if (res.status === 429) {
        setRequest({ token, status: 'error', limit: (await res.json()).limit });
        return;
      }
      if (!res.ok) throw new Error(`return lookup answered ${res.status}`);
      found.set(token, await res.json());
      setRequest({ token, status: 'done' });
    } catch {
      setRequest({ token, status: 'error' });
    }
  }

  return {
    returnLeg: result.returnLeg ?? loaded?.returnLeg,
    price: loaded?.price ?? result.price,
    status,
    limit: status === 'error' ? request?.limit : undefined,
    canLoad: Boolean(token && result.returnDate && !result.returnLeg && !loaded),
    load,
  };
}
