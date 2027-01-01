import type { useReturnLeg } from '@/hooks/useReturnLeg';
import { FlightLeg, SearchResult } from '@/types/search';
import { formatDuration, formatPrice } from '@/lib/utils/format-price';
import { AirlineLogo } from './AirlineLogo';
import { limitReason, limitResets, SignInForMore } from './LimitNotice';

export function formatLegDate(date?: string): string {
  if (!date) return '';
  return new Date(date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Shows exact times when the provider gives them, otherwise the hour. */
function formatClock(time?: string, hour?: number): string | null {
  const [h, m] = time ? time.split(':').map(Number) : [hour, undefined];
  if (h === undefined || Number.isNaN(h)) return null;
  const suffix = h < 12 ? 'am' : 'pm';
  return `${h % 12 || 12}${m === undefined ? '' : `:${String(m).padStart(2, '0')}`} ${suffix}`;
}

function stopsLabel(stops: number): string {
  return stops === 0 ? 'Nonstop' : stops === 1 ? '1 stop' : `${stops} stops`;
}

function layoverLabel(leg: FlightLeg): string {
  return (leg.layovers ?? [])
    .map((code, i) => {
      const min = leg.layoverDurations?.[i];
      return min ? `${code} ${Math.floor(min / 60)}h ${min % 60}m` : code;
    })
    .join(', ');
}

interface FlightLegsProps {
  result: SearchResult;
  returnState: ReturnType<typeof useReturnLeg>;
  oneWay: boolean;
}

/** Outbound flight, and the return when there is one. Used by both result layouts. */
export function FlightLegs({ result, returnState, oneWay }: FlightLegsProps) {
  const { returnLeg, price, status, limit, canLoad, load } = returnState;
  const hasReturn = !oneWay && Boolean(result.returnDate);

  return (
    <div className="space-y-4">
      <Leg date={result.departureDate} from={result.origin} to={result.destination} leg={result} />
      {hasReturn && (
        <div aria-live="polite">
          {returnLeg ? (
            <>
              <Leg date={result.returnDate} from={result.destination} to={result.origin} leg={returnLeg} />
              {price !== result.price && (
                <p className="pl-11 mt-1 text-[13px] leading-5 text-slate-600">
                  With this return, the round trip is {formatPrice(price, result.currency)}.
                </p>
              )}
            </>
          ) : (
            <p className="pl-11 text-sm text-slate-600">
              <span className="font-medium text-slate-900">Return {formatLegDate(result.returnDate)}</span>
              {' '}included in the price.{' '}
              {canLoad && status !== 'error' ? (
                <button
                  type="button"
                  onClick={load}
                  disabled={status === 'loading'}
                  className="font-medium text-brand hover:underline underline-offset-2 disabled:text-slate-600 disabled:no-underline"
                >
                  {status === 'loading' ? 'Finding the return flight…' : 'Show return flight'}
                </button>
              ) : (
                'Choose the return flight when you book.'
              )}
              {limit && <> {limitReason(limit)}{limitResets(limit)} <SignInForMore limit={limit} /></>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Leg({ date, from, to, leg }: { date?: string; from: string; to: string; leg: FlightLeg }) {
  const dep = formatClock(leg.departureTime, leg.departureHour);
  const arr = formatClock(leg.arrivalTime, leg.arrivalHour);
  const times = dep && arr ? `${dep} – ${arr}` : null;
  const dayOffset = leg.arrivalDayOffset;
  const layovers = layoverLabel(leg);
  return (
    <div className="flex items-start gap-3">
      <AirlineLogo code={leg.airlineCode} name={leg.airline} />
      <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto] sm:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,0.9fr)] gap-x-4">
        <div className="min-w-0">
          <p className="text-base leading-6 font-semibold text-slate-900 tabular-nums">
            {times ?? formatLegDate(date)}
            {times && dayOffset ? <sup className="ml-0.5 text-xs font-medium text-slate-600">+{dayOffset}</sup> : null}
          </p>
          <p className="text-[13px] leading-5 text-slate-600 truncate">
            {[times && formatLegDate(date), leg.airline].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="text-right sm:text-left">
          <p className="text-sm leading-6 font-medium text-slate-900">{stopsLabel(leg.stops)}</p>
          <p className="text-[13px] leading-5 text-slate-600 sm:truncate" title={layovers}>
            <span className="sm:hidden">{formatDuration(leg.duration)}</span>
            <span className="hidden sm:inline">{layovers}</span>
          </p>
        </div>
        <div className="hidden sm:block">
          <p className="text-sm leading-6 text-slate-900 tabular-nums">{formatDuration(leg.duration)}</p>
          <p className="text-[13px] leading-5 text-slate-600">{from}–{to}</p>
        </div>
      </div>
    </div>
  );
}
