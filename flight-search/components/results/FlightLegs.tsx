import { SearchResult } from '@/types/search';
import { formatDuration } from '@/lib/utils/format-price';
import { AirlineLogo } from './AirlineLogo';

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

function layoverLabel(result: SearchResult): string {
  return (result.layovers ?? [])
    .map((code, i) => {
      const min = result.layoverDurations?.[i];
      return min ? `${code} ${Math.floor(min / 60)}h ${min % 60}m` : code;
    })
    .join(', ');
}

/** Outbound flight, and the return when there is one. Used by both result layouts. */
export function FlightLegs({ result, oneWay }: { result: SearchResult; oneWay: boolean }) {
  const dep = formatClock(result.departureTime, result.departureHour);
  const arr = formatClock(result.arrivalTime, result.arrivalHour);
  const retDep = formatClock(undefined, result.returnDepartureHour);
  const retArr = formatClock(undefined, result.returnArrivalHour);
  const hasReturn = !oneWay && Boolean(result.returnDate);

  return (
    <div className="space-y-4">
      <Leg
        date={result.departureDate}
        times={dep && arr ? `${dep} – ${arr}` : null}
        dayOffset={result.arrivalDayOffset}
        from={result.origin}
        to={result.destination}
        result={result}
      />
      {hasReturn && (retDep && retArr ? (
        <Leg
          date={result.returnDate}
          times={`${retDep} – ${retArr}`}
          from={result.destination}
          to={result.origin}
          result={result}
        />
      ) : (
        <p className="pl-11 text-sm text-slate-600">
          <span className="font-medium text-slate-900">Return {formatLegDate(result.returnDate)}</span>
          {' '}included in the price. Choose the return flight when you book.
        </p>
      ))}
    </div>
  );
}

function Leg({ date, times, dayOffset, from, to, result }: {
  date?: string; times: string | null; dayOffset?: number; from: string; to: string; result: SearchResult;
}) {
  const layovers = layoverLabel(result);
  return (
    <div className="flex items-start gap-3">
      <AirlineLogo code={result.airlineCode} name={result.airline} />
      <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto] sm:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,0.9fr)] gap-x-4">
        <div className="min-w-0">
          <p className="text-base leading-6 font-semibold text-slate-900 tabular-nums">
            {times ?? formatLegDate(date)}
            {times && dayOffset ? <sup className="ml-0.5 text-xs font-medium text-slate-600">+{dayOffset}</sup> : null}
          </p>
          <p className="text-[13px] leading-5 text-slate-600 truncate">
            {times ? `${formatLegDate(date)} · ` : ''}{result.airline}
          </p>
        </div>
        <div className="text-right sm:text-left">
          <p className="text-sm leading-6 font-medium text-slate-900">{stopsLabel(result.stops)}</p>
          <p className="text-[13px] leading-5 text-slate-600 sm:truncate" title={layovers}>
            <span className="sm:hidden">{formatDuration(result.duration)}</span>
            <span className="hidden sm:inline">{layovers}</span>
          </p>
        </div>
        <div className="hidden sm:block">
          <p className="text-sm leading-6 text-slate-900 tabular-nums">{formatDuration(result.duration)}</p>
          <p className="text-[13px] leading-5 text-slate-600">{from}–{to}</p>
        </div>
      </div>
    </div>
  );
}
