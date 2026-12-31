import { NextResponse } from 'next/server';

/**
 * Guard for diagnostic routes that spend paid API calls or change server state.
 * Returns a 404 response on any deployed build, or null when running `next dev`.
 */
export function blockInProduction(): NextResponse | null {
  if (process.env.NODE_ENV !== 'production') return null;
  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
