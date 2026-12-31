import { NextRequest, NextResponse } from 'next/server';

// TEMPORARY: checks what the Aviasales Data API returns. Previews only, removed before review.
const ENDPOINTS = ['grouped_prices', 'prices_for_dates'];
const PARAMS = [
  'origin', 'destination', 'departure_at', 'return_at', 'group_by', 'direct', 'market', 'one_way',
  'min_trip_duration', 'max_trip_duration', 'limit', 'page', 'sorting', 'unique',
];

export async function GET(req: NextRequest) {
  if (process.env.VERCEL_ENV !== 'preview') return new NextResponse(null, { status: 404 });
  const query = req.nextUrl.searchParams;
  const endpoint = ENDPOINTS.find((e) => e === query.get('endpoint')) ?? ENDPOINTS[0];
  const url = new URL(`https://api.travelpayouts.com/aviasales/v3/${endpoint}`);
  url.searchParams.set('currency', 'usd');
  for (const name of PARAMS) {
    const value = query.get(name);
    if (value) url.searchParams.set(name, value);
  }
  const response = await fetch(url, {
    headers: { 'X-Access-Token': process.env.AVIASALES_TOKEN ?? '' },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  return NextResponse.json({ status: response.status, body: await response.json().catch(() => null) });
}
