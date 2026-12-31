import { NextRequest, NextResponse } from 'next/server';
import { isCrawler } from '@/lib/crawlers';

/** Stops crawlers from starting flight searches, because each one uses paid SerpApi lookups. */
export function proxy(request: NextRequest) {
  if (isCrawler(request.headers.get('user-agent'))) {
    return NextResponse.json({ error: 'Not available to crawlers' }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/api/search/:path*', '/api/trending-flights', '/api/price-history'],
};
