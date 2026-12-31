'use client';

import { useRouter } from 'next/navigation';
import { Bookmark } from 'lucide-react';
import { toast } from 'sonner';
import { savePending, useSavedFlights } from '@/hooks/useSavedFlights';
import { SavedFlightsUnavailableError, toSavedFlight, type SaveOptions } from '@/lib/supabase/saved-flights';
import type { SearchResult } from '@/types/search';

interface Props extends SaveOptions {
  result: SearchResult;
}

export function SaveFlightButton({ result, ...options }: Props) {
  const router = useRouter();
  const { flights, signedIn, authLoading, status, add, remove } = useSavedFlights();

  // Sample prices are not real flights, so there is nothing to come back to.
  if (result.dataSource === 'demo') return null;

  const flight = toSavedFlight(result, options);
  const saved = flights.some((f) => f.flight_key === flight.flight_key);
  const place = result.destinationCity || result.destination;

  async function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation(); // the card around this button opens the booking page

    if (!signedIn) {
      savePending(flight);
      toast('Sign in to save this flight', {
        description: 'We’ll add it to your saved flights.',
        action: { label: 'Sign in', onClick: () => router.push('/login?next=/account/saved') },
      });
      return;
    }
    try {
      if (saved) {
        await remove(flight.flight_key);
        toast('Removed from saved flights');
      } else {
        await add(flight);
        toast.success('Flight saved', {
          action: { label: 'View', onClick: () => router.push('/account/saved') },
        });
      }
    } catch (err) {
      toast.error(err instanceof SavedFlightsUnavailableError ? err.message : 'Could not update your saved flights');
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      onKeyDown={(e) => e.stopPropagation()}
      disabled={authLoading || status === 'loading'}
      aria-pressed={saved}
      aria-label={saved ? `Remove flight to ${place} from saved flights` : `Save flight to ${place}`}
      title={saved ? 'Saved' : 'Save'}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand ${
        saved ? 'text-brand' : 'text-slate-500 hover:text-slate-900'
      }`}
    >
      <Bookmark className="h-5 w-5" strokeWidth={1.75} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}
