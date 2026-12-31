import { NextRequest, NextResponse } from 'next/server';
import { orchestrateSearch, SearchCoverage } from '@/lib/search/orchestrator';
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

    const userIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      request.headers.get('x-real-ip') ??
      '127.0.0.1';
    let coverage: SearchCoverage | undefined;
    const results = await orchestrateSearch(body, userIp, undefined, { onCoverage: (c) => { coverage = c; } });
    if (results.length === 0 && coverage?.checked === 0) {
      return NextResponse.json({ error: PROVIDERS_DOWN_MESSAGE }, { status: 503 });
    }
    return NextResponse.json({ results });
  } catch (error) {
    console.error('Search error:', error);
    return NextResponse.json(
      { error: SEARCH_ERROR_MESSAGE },
      { status: 500 }
    );
  }
}
