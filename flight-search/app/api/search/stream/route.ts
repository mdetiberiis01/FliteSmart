import { after, NextRequest } from 'next/server';
import { orchestrateSearch, SearchCoverage } from '@/lib/search/orchestrator';
import { PROVIDERS_DOWN_MESSAGE, SEARCH_ERROR_MESSAGE } from '@/lib/search/messages';
import { limitsFor } from '@/lib/search/lookup-limits';
import { MAX_NIGHTS } from '@/lib/hotels/totals';
import { searchCombos, searchStays } from '@/lib/hotels/stay-search';
import type { SearchParams } from '@/types/search';

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const params: SearchParams = await req.json();

  const mode = params.mode ?? 'flights';

  if (!params.destination || (!params.origin && mode !== 'hotels')) {
    return new Response(JSON.stringify({ error: 'Missing origin or destination' }), { status: 400 });
  }
  if (mode !== 'flights') {
    const { tripDays = 7, travelers = 1, hotelStars = 0 } = params;
    const whole = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
    if (!whole(tripDays, 1, MAX_NIGHTS)) {
      return new Response(JSON.stringify({ error: `Hotel searches cover 1 to ${MAX_NIGHTS} nights.` }), { status: 400 });
    }
    if (!whole(travelers, 1, 9) || !whole(hotelStars, 0, 5)) {
      return new Response(JSON.stringify({ error: 'Invalid search' }), { status: 400 });
    }
  }

  // Set when the visitor closes the page or searches again, so that no more lookups are paid for.
  const left = new AbortController();
  req.signal.addEventListener('abort', () => left.abort());
  const limits = await limitsFor(req, left.signal);
  const encoder = new TextEncoder();

  // Vercel may stop a search once its visitor leaves. Lookups already sent are paid for either way,
  // so this keeps it running until their prices are saved for the next person who asks.
  const ended = Promise.withResolvers<void>();
  after(ended.promise);

  const stream = new ReadableStream({
    cancel() { left.abort(); },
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
        let found = 0;
        const onBatch = (batch: object[]) => { found += batch.length; send({ results: batch }); };
        const onCoverage = (c: SearchCoverage) => { coverage = c; };
        await limits.run(async () => {
          if (mode === 'hotels') await searchStays(params, onBatch, onCoverage);
          else if (mode === 'combo') await searchCombos(params, onBatch, onCoverage);
          else await orchestrateSearch(params, onBatch, { onCoverage });
        });
        const limit = limits.reached();
        const incomplete = coverage !== undefined && coverage.checked < coverage.planned;
        if (limit) {
          send({ done: true, limit });
        } else if (incomplete && coverage?.checked === 0 && found === 0) {
          send({ error: PROVIDERS_DOWN_MESSAGE });
        } else {
          send(incomplete ? { done: true, incomplete: true } : { done: true });
        }
      } catch (err) {
        console.error('[search/stream]', err);
        send({ error: SEARCH_ERROR_MESSAGE });
      } finally {
        ended.resolve();
        // Closing throws if the visitor already left.
        if (!left.signal.aborted) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...limits.headers,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
