import { countLookup } from '../search/lookup-limits';
import { providerFetch, ProviderHttpError } from '../search/provider-fetch';

const SERPAPI_KEY = process.env.SERPAPI_KEY || '';

export function hasSerpApiKey(): boolean {
  return Boolean(SERPAPI_KEY);
}

/**
 * One paid search, unless the same one was made recently. Every engine, flights or hotels,
 * draws on the same monthly allowance. Throws if SerpApi can't answer, or
 * if a visitor's search has reached a limit and there is no saved reply.
 */
export async function serpApiSearch<T extends { error?: string; search_metadata?: { created_at?: string } }>(
  params: Record<string, string>,
  reuseSeconds: number
): Promise<T> {
  const url = new URL('https://serpapi.com/search');
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  url.searchParams.set('currency', 'USD');
  url.searchParams.set('hl', 'en');
  url.searchParams.set('gl', 'us');
  url.searchParams.set('api_key', SERPAPI_KEY);

  // Successful responses are shared between requests, so repeating a search is free.
  // Next.js serves an expired copy once before refreshing it. The time window is a header,
  // and so part of the cache key, which means a copy from an earlier window is never matched.
  const init: RequestInit = reuseSeconds > 0
    ? {
        next: { revalidate: reuseSeconds },
        headers: { 'X-Reuse-Window': `${reuseSeconds}-${Math.floor(Date.now() / (reuseSeconds * 1000))}` },
      }
    : { cache: 'no-store' };
  const request = async (): Promise<T> => (await providerFetch('serpapi', url.toString(), init)).json();
  const lookup = await countLookup([params, init.headers]);
  const data = await request().catch((err) => {
    // SerpApi does not charge for its own errors, so one more try is free. A bad key, an
    // empty balance or a timeout would only fail again or cost twice.
    if (err instanceof ProviderHttpError && err.status >= 500) return request();
    throw err;
  }).catch(async (err) => {
    // An error is free, but after a timeout SerpApi may still have finished the search and charged for it.
    await lookup?.failed(!(err instanceof ProviderHttpError));
    throw err;
  });
  await lookup?.answered(data.search_metadata?.created_at);
  if (data.error) console.error('[serpapi] error:', data.error);
  return data;
}
