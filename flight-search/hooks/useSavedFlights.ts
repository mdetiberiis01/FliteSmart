'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@/lib/auth-context';
import {
  deleteSavedFlight,
  insertSavedFlight,
  listSavedFlights,
  type NewSavedFlight,
  type SavedFlight,
} from '@/lib/supabase/saved-flights';

/**
 * One list shared by every save button and the saved page, so a results page with many
 * buttons loads it once and they all stay in step.
 */
interface State {
  userId: string | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  flights: SavedFlight[];
  error: Error | null;
}

const EMPTY: State = { userId: null, status: 'idle', flights: [], error: null };
let state = EMPTY;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};

// A flight picked while signed out waits here until the person signs in.
const PENDING_KEY = 'flitesmart:pending-save';
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function savePending(flight: NewSavedFlight) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ flight, at: Date.now() }));
  } catch { /* storage is blocked: the person can save again after signing in */ }
}

function takePending(): NewSavedFlight | null {
  try {
    const stored = localStorage.getItem(PENDING_KEY);
    localStorage.removeItem(PENDING_KEY);
    if (!stored) return null;
    const { flight, at } = JSON.parse(stored) as { flight: NewSavedFlight; at: number };
    return Date.now() - at < PENDING_MAX_AGE_MS ? flight : null;
  } catch {
    return null;
  }
}

async function load(userId: string) {
  set({ userId, status: 'loading', flights: [], error: null });
  try {
    const pending = takePending();
    if (pending) await insertSavedFlight(pending);
    const flights = await listSavedFlights();
    if (state.userId === userId) set({ status: 'ready', flights });
  } catch (err) {
    if (state.userId === userId) set({ status: 'error', error: err instanceof Error ? err : new Error(String(err)) });
  }
}

async function add(flight: NewSavedFlight) {
  const { userId } = state;
  const temporary: SavedFlight = { ...flight, id: flight.flight_key, created_at: new Date().toISOString() };
  set({ flights: [temporary, ...state.flights.filter((f) => f.flight_key !== flight.flight_key)] });
  try {
    await insertSavedFlight(flight);
  } catch (err) {
    if (state.userId === userId) set({ flights: state.flights.filter((f) => f !== temporary) });
    throw err;
  }
}

async function remove(flightKey: string) {
  const { userId } = state;
  const removed = state.flights.find((f) => f.flight_key === flightKey);
  set({ flights: state.flights.filter((f) => f.flight_key !== flightKey) });
  try {
    await deleteSavedFlight(flightKey);
  } catch (err) {
    if (removed && state.userId === userId) set({ flights: [removed, ...state.flights] });
    throw err;
  }
}

export function useSavedFlights() {
  const { user, loading: authLoading } = useAuth();
  const current = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (authLoading || state.userId === userId) return;
    if (userId) load(userId);
    else set(EMPTY);
  }, [authLoading, userId]);

  return {
    ...current,
    signedIn: !!userId,
    authLoading,
    add,
    remove,
    retry: () => { if (userId) load(userId); },
  };
}
