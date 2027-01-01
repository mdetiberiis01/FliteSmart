import type { LimitReached } from '@/types/limits';
import { LimitNotice } from './LimitNotice';

/** Messages that every kind of results page can show. */

export function SearchFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="panel px-6 py-12 text-center">
      <h1 className="text-xl font-semibold text-slate-900">We couldn’t finish this search</h1>
      <p className="mt-2 mb-5 text-[15px] text-slate-600">{message}</p>
      <button type="button" onClick={onRetry} className="btn btn-primary">Try again</button>
    </div>
  );
}

interface Props {
  /** What is priced, such as "fares". */
  noun: string;
  isSample: boolean;
  stoppedEarly: boolean;
  incomplete: boolean;
  limit?: LimitReached;
  /** What a search still shows once a limit is reached, such as "free and saved fares". */
  stillShown: string;
  hasResults: boolean;
  onRetry: () => void;
}

export function SearchNotices({ noun, isSample, stoppedEarly, incomplete, limit, stillShown, hasResults, onRetry }: Props) {
  return (
    <>
      {isSample && (
        <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          These are sample prices, not live {noun}.
        </p>
      )}

      {stoppedEarly && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          Search stopped early, so there may be other {noun}.
          <button type="button" onClick={onRetry} className="btn btn-secondary btn-sm">Try again</button>
        </div>
      )}

      {limit && <LimitNotice limit={limit} stillShown={stillShown} hasResults={hasResults} />}

      {incomplete && (
        <p className="mb-4 text-sm text-slate-700">Some dates couldn’t be checked, so there may be other {noun}.</p>
      )}
    </>
  );
}

export function SearchStatus({ isLoading, children }: { isLoading: boolean; children: React.ReactNode }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
      {isLoading && <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-300 border-t-brand animate-spin" aria-hidden="true" />}
      {children}
    </p>
  );
}
