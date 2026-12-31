'use client';

import { Analytics } from '@vercel/analytics/next';

/**
 * Counts page views in Vercel Web Analytics, without cookies. Everything after the path is
 * dropped, because sign-in links carry tokens there and searches carry travel plans.
 */
export function UsageTracking() {
  return <Analytics beforeSend={(event) => ({ ...event, url: event.url.split(/[?#]/)[0] })} />;
}
