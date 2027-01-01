'use client';

import { useCallback, useEffect, useState } from 'react';
import { authHeader } from '@/lib/supabase/auth-header';
import type { LimitReached } from '@/types/limits';

interface StreamEvent<T> {
  done?: boolean;
  incomplete?: boolean;
  limit?: LimitReached;
  error?: string;
  results?: T[];
}

/**
 * Runs a search and adds results as they arrive. `merge` decides which of them to keep, and must
 * be defined outside the component. Remount the component to search for something else.
 */
export function useSearchStream<T>(body: object, merge: (results: T[]) => T[]) {
  const [results, setResults] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const [limit, setLimit] = useState<LimitReached>();
  const [attempt, setAttempt] = useState(0);
  const request = JSON.stringify(body);

  useEffect(() => {
    const abortController = new AbortController();

    async function runSearch() {
      try {
        const res = await fetch('/api/search/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...await authHeader() },
          body: request,
          signal: abortController.signal,
        });

        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          setError((data as { error?: string }).error || 'Check your connection and try again.');
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            // A finished search says so, which means this one was cut off.
            setError('The connection dropped before the search finished.');
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';
          for (const event of events) {
            if (!event.startsWith('data: ')) continue;
            try {
              const payload = JSON.parse(event.slice(6)) as StreamEvent<T>;
              if (payload.done) { setIncomplete(Boolean(payload.incomplete)); setLimit(payload.limit); return; }
              if (payload.error) { setError(payload.error); return; }
              const batch = payload.results;
              if (batch?.length) setResults((prev) => merge([...prev, ...batch]));
            } catch { /* ignore malformed chunks */ }
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setError('Check your connection and try again.');
      } finally {
        if (!abortController.signal.aborted) setIsLoading(false);
      }
    }

    runSearch();

    return () => abortController.abort();
  }, [request, attempt, merge]);

  const retry = useCallback(() => {
    setIsLoading(true);
    setResults([]);
    setError(null);
    setIncomplete(false);
    setLimit(undefined);
    setAttempt((n) => n + 1);
  }, []);
  return { results, isLoading, error, incomplete, limit, retry };
}
