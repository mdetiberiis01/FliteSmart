import { NextRequest } from 'next/server';
import { orchestrateSearch, SearchCoverage } from '@/lib/search/orchestrator';
import { PROVIDERS_DOWN_MESSAGE, SEARCH_ERROR_MESSAGE } from '@/lib/search/messages';
import type { SearchParams } from '@/types/search';

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const params: SearchParams = await req.json();

  if (!params.origin || !params.destination) {
    return new Response(JSON.stringify({ error: 'Missing origin or destination' }), { status: 400 });
  }

  const userIp = req.headers.get('x-forwarded-for') ?? undefined;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: object) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // client disconnected
        }
      };

      try {
        let coverage: SearchCoverage | undefined;
        const results = await orchestrateSearch(params, userIp, (batch) => send({ results: batch }), {
          onCoverage: (c) => { coverage = c; },
        });
        const incomplete = coverage !== undefined && coverage.checked < coverage.planned;
        if (incomplete && coverage?.checked === 0 && results.length === 0) {
          send({ error: PROVIDERS_DOWN_MESSAGE });
        } else {
          send(incomplete ? { done: true, incomplete: true } : { done: true });
        }
      } catch (err) {
        console.error('[search/stream]', err);
        send({ error: SEARCH_ERROR_MESSAGE });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
