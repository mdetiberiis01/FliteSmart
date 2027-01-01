'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { LimitReached } from '@/types/limits';

interface Props {
  limit: LimitReached;
  /** What can still be shown, such as "free and saved fares". */
  stillShown: string;
  hasResults: boolean;
}

/** Says why a search stopped short, and when full search is back. */
export function LimitNotice({ limit, stillShown, hasResults }: Props) {
  return (
    <div role="status" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
      <p className="font-semibold">{limitReason(limit)}</p>
      <p>
        {hasResults ? `These are ${stillShown}, so there may be better ones.` : `We only have ${stillShown} to show for now, and there are none for this search.`}
        {limitResets(limit)}
      </p>
      <p><SignInForMore limit={limit} /></p>
    </div>
  );
}

export function limitReason({ scope }: LimitReached): string {
  return {
    person: 'You’ve used all your full searches for today.',
    network: 'People on your internet connection have used all their full searches for today.',
    site: 'FliteSmart has used all its full searches for this month.',
  }[scope];
}

export function limitResets({ scope, resetsAt }: LimitReached): string {
  return resetsAt ? ` Full search is back ${when(resetsAt, scope === 'site')}.` : '';
}

export function SignInForMore({ limit }: { limit: LimitReached }) {
  const here = `${usePathname()}?${useSearchParams()}`;
  if (limit.scope === 'site' || limit.signedIn) return null;
  return <><Link href={`/login?next=${encodeURIComponent(here)}`} className="link">Sign in</Link> to get more searches today. It’s free.</>;
}

function when(iso: string, dateOnly: boolean): string {
  const date = new Date(iso);
  if (dateOnly) return `on ${date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}`;
  const day = date.toDateString() === new Date().toDateString() ? 'today' : 'tomorrow';
  return `${day} at ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}
