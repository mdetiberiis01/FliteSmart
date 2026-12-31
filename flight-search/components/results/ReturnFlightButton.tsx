'use client';

import type { useReturnLeg } from '@/hooks/useReturnLeg';

/** Stands in for the return flight until someone asks for it. */
export function ReturnFlightButton({ date, state }: { date: string; state: ReturnType<typeof useReturnLeg> }) {
  return (
    <div className="flex flex-1 flex-wrap items-center justify-between gap-2 py-1 text-xs text-slate-500" aria-live="polite">
      <span>Return {date}, included in the price</span>
      {state.canLoad && (
        <button
          type="button"
          disabled={state.status === 'loading'}
          onClick={(e) => {
            e.stopPropagation(); // the card itself opens the booking page
            state.load();
          }}
          className="py-1 font-medium text-brand hover:underline disabled:text-slate-400 disabled:no-underline"
        >
          {state.status === 'loading' ? 'Finding return flight…' : state.status === 'error' ? 'Not available. Try again' : 'Show return flight'}
        </button>
      )}
    </div>
  );
}
