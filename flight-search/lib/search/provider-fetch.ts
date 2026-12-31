/**
 * Fetch for flight providers. Every request has a time limit, and a provider that keeps
 * failing is left alone for a while so that searches stop waiting on it.
 */

export type Provider = 'tequila' | 'serpapi' | 'amadeus' | 'aviasales';

const TIMEOUT_MS: Record<Provider, number> = {
  serpapi: 20_000,
  tequila: 6_000,
  amadeus: 8_000,
  aviasales: 4_000, // asked before SerpApi, so a search waits for it
};

const PAUSE_MS = 2 * 60 * 1000;
const FAILURES_BEFORE_PAUSE = 3;

const health = new Map<Provider, { failures: number; pausedUntil: number }>();

function recordFailure(provider: Provider) {
  const failures = (health.get(provider)?.failures ?? 0) + 1;
  const pausedUntil = failures >= FAILURES_BEFORE_PAUSE ? Date.now() + PAUSE_MS : 0;
  health.set(provider, { failures, pausedUntil });
}

/** Throws when the provider is paused, unreachable, too slow or answers with an error status. */
export async function providerFetch(provider: Provider, url: string, init: RequestInit = {}): Promise<Response> {
  // SerpApi is never paused: its earlier answers are reused for free through this same call.
  const canPause = provider !== 'serpapi';
  if (canPause && (health.get(provider)?.pausedUntil ?? 0) > Date.now()) {
    throw new Error(`${provider} is paused after repeated failures`);
  }

  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS[provider]) });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new ProviderHttpError(provider, response.status, detail.slice(0, 300));
    }
    health.delete(provider);
    return response;
  } catch (err) {
    // A 4xx other than these is about one request (such as an unknown airport), not the provider.
    const status = err instanceof ProviderHttpError ? err.status : 0;
    if (canPause && (status === 0 || status >= 500 || [401, 403, 429].includes(status))) recordFailure(provider);
    throw err;
  }
}

export class ProviderHttpError extends Error {
  constructor(provider: Provider, readonly status: number, detail: string) {
    super(`${provider} answered ${status} ${detail}`);
  }
}
