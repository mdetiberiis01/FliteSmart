import { NextRequest, NextResponse } from 'next/server';
import { orchestrateSearch, SearchCoverage } from '@/lib/search/orchestrator';
import { limitsFor } from '@/lib/search/lookup-limits';
import { PROVIDERS_DOWN_MESSAGE, SEARCH_ERROR_MESSAGE } from '@/lib/search/messages';
import { SearchParams } from '@/types/search';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body: SearchParams = await request.json();

    if (!body.origin || !body.destination) {
      return NextResponse.json(
        { error: 'Origin and destination are required' },
        { status: 400 }
      );
    }

    let coverage: SearchCoverage | undefined;
    const limits = await limitsFor(request, 'search');
    const results = await limits.run(() => orchestrateSearch(body, undefined, { onCoverage: (c) => { coverage = c; } }));
    const limit = limits.reached();
    if (limit) return NextResponse.json({ results, limit }, { headers: limits.headers });
    if (results.length === 0 && coverage?.checked === 0) {
      return NextResponse.json({ error: PROVIDERS_DOWN_MESSAGE }, { status: 503, headers: limits.headers });
    }
    return NextResponse.json({ results }, { headers: limits.headers });
  } catch (error) {
    console.error('Search error:', error);
    return NextResponse.json(
      { error: SEARCH_ERROR_MESSAGE },
      { status: 500 }
    );
  }
}
