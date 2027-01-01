'use client';

import { useMemo } from 'react';
import { SearchResult } from '@/types/search';
import { formatPrice } from '@/lib/utils/format-price';

export interface Filters {
  stops: number[];
  maxPrice: number;
  maxDurationMin: number;
  depTimeFrom: number;   // 0–23
  depTimeTo: number;     // 0–23
  arrTimeFrom: number;   // 0–23
  arrTimeTo: number;     // 0–23
  airlines: string[];
}

export const defaultFilters: Filters = {
  stops: [],
  maxPrice: Infinity,
  maxDurationMin: Infinity,
  depTimeFrom: 0,
  depTimeTo: 23,
  arrTimeFrom: 0,
  arrTimeTo: 23,
  airlines: [],
};

export function isFilterActive(f: Filters): boolean {
  return (
    f.stops.length > 0 ||
    f.maxPrice !== Infinity ||
    f.maxDurationMin !== Infinity ||
    f.depTimeFrom !== 0 ||
    f.depTimeTo !== 23 ||
    f.arrTimeFrom !== 0 ||
    f.arrTimeTo !== 23 ||
    f.airlines.length > 0
  );
}

function parseDurationMinutes(iso: string): number {
  const h = parseInt(iso.match(/(\d+)H/)?.[1] ?? '0');
  const m = parseInt(iso.match(/(\d+)M/)?.[1] ?? '0');
  return h * 60 + m;
}

function fmtDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function fmtHour(h: number): string {
  if (h === 0) return '12am';
  if (h < 12) return `${h}am`;
  if (h === 12) return '12pm';
  return `${h - 12}pm`;
}

const AIRLINE_NAMES: Record<string, string> = {
  AA: 'American', DL: 'Delta', UA: 'United', WN: 'Southwest',
  B6: 'JetBlue', AS: 'Alaska', NK: 'Spirit', F9: 'Frontier',
  G4: 'Allegiant', SY: 'Sun Country', BA: 'British Airways',
  KL: 'KLM', AF: 'Air France', LH: 'Lufthansa', EK: 'Emirates', QR: 'Qatar',
  SQ: 'Singapore', CX: 'Cathay', JL: 'Japan Air', NH: 'ANA',
  KE: 'Korean Air', TK: 'Turkish', IB: 'Iberia', AZ: 'ITA',
};

interface SectionProps { title: string; children: React.ReactNode }
function Section({ title, children }: SectionProps) {
  return (
    <div className="py-4 border-t border-slate-200">
      <h3 className="text-sm font-semibold text-slate-900 mb-2.5">{title}</h3>
      {children}
    </div>
  );
}

interface CheckRowProps {
  label: string;
  count?: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
}
function CheckRow({ label, count, checked, onChange }: CheckRowProps) {
  return (
    <label className="flex items-center gap-2.5 py-1.5 cursor-pointer group has-focus-visible:outline-2 outline-brand rounded">
      <div className={`w-[18px] h-[18px] rounded border flex items-center justify-center shrink-0 transition-colors ${
        checked ? 'bg-brand border-brand' : 'border-slate-400 group-hover:border-brand'
      }`}>
        {checked && (
          <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
            <path d="M1 4l2.5 2.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <input type="checkbox" className="sr-only" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="flex-1 text-sm text-slate-700">{label}</span>
      {count !== undefined && <span className="text-[13px] text-slate-600 tabular-nums">{count}</span>}
    </label>
  );
}

interface RangeProps {
  label: string;
  min: number; max: number; value: number;
  clampMin?: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
  isMax?: boolean;
}
function RangeSlider({ label, min, max, value, clampMin, onChange, format, isMax }: RangeProps) {
  // pct uses min=0 so the visual position of clampMin is proportional to the full range
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div>
      <div className="relative h-5 mb-1">
        <div className="absolute top-2 left-0 right-0 h-1 bg-slate-200 rounded-full" />
        <div className="absolute top-2 h-1 bg-brand rounded-full"
          style={isMax ? { left: 0, right: `${100 - pct}%` } : { left: `${pct}%`, right: 0 }} />
        <input
          type="range" aria-label={label} aria-valuetext={format(value)} min={clampMin ?? min} max={max} value={value}
          onChange={e => onChange(Number(e.target.value))}
          className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div
          className="absolute top-0 w-5 h-5 bg-white border-2 border-brand rounded-full shadow-sm pointer-events-none peer-focus-visible:outline-2 outline-offset-2 outline-brand"
          style={{ left: `calc(${pct}% - 10px)` }}
        />
      </div>
      <div className="text-[13px] text-slate-700 text-right">{format(value)}</div>
    </div>
  );
}

interface TimeRangeProps {
  label: string;
  from: number; to: number;
  onChange: (from: number, to: number) => void;
}

// Two sliders share one track, so only their handles take clicks.
const TIME_HANDLE = 'absolute inset-0 w-full h-full appearance-none bg-transparent pointer-events-none outline-none'
  + ' [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-brand [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:cursor-grab'
  + ' [&::-moz-range-track]:bg-transparent [&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:h-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-brand [&::-moz-range-thumb]:cursor-grab'
  + ' focus-visible:[&::-webkit-slider-thumb]:outline-2 focus-visible:[&::-webkit-slider-thumb]:outline-offset-2 focus-visible:[&::-webkit-slider-thumb]:outline-brand focus-visible:[&::-moz-range-thumb]:outline-2 focus-visible:[&::-moz-range-thumb]:outline-offset-2 focus-visible:[&::-moz-range-thumb]:outline-brand';

/** The centre of a 24px handle, which stays inside the track at both ends. */
function handleCentre(hour: number): string {
  return `calc(${(hour / 23) * 100}% + ${12 - (hour / 23) * 24}px)`;
}

function TimeRangeSlider({ label, from, to, onChange }: TimeRangeProps) {
  return (
    <div>
      <div className="relative h-7 mb-1">
        <div className="absolute inset-x-0 top-3 h-1 bg-slate-200 rounded-full" />
        <div
          className="absolute top-3 h-1 bg-brand rounded-full"
          style={{ left: handleCentre(from), width: `calc(${handleCentre(to)} - ${handleCentre(from)})` }}
        />
        <input
          type="range" min={0} max={23} value={from}
          aria-label={`Earliest ${label}`} aria-valuetext={fmtHour(from)}
          onChange={(e) => onChange(Math.min(Number(e.target.value), to - 1), to)}
          className={`${TIME_HANDLE} ${from > 11 ? 'z-10' : ''}`}
        />
        <input
          type="range" min={0} max={23} value={to}
          aria-label={`Latest ${label}`} aria-valuetext={fmtHour(to)}
          onChange={(e) => onChange(from, Math.max(Number(e.target.value), from + 1))}
          className={TIME_HANDLE}
        />
      </div>
      <div className="flex justify-between text-[13px] text-slate-700">
        <span>{fmtHour(from)}</span>
        <span>{fmtHour(to)}</span>
      </div>
    </div>
  );
}

interface Props {
  results: SearchResult[];
  filters: Filters;
  onChange: (f: Filters) => void;
}

export function FilterPanel({ results, filters, onChange }: Props) {
  const stats = useMemo(() => {
    const prices = results.map(r => r.price);
    const durations = results.map(r => parseDurationMinutes(r.duration));
    const stopCounts = { 0: 0, 1: 0, 2: 0 } as Record<number, number>;
    const airlineCounts: Record<string, number> = {};
    const hasHours = results.some(r => r.departureHour !== undefined);
    const hasArrival = results.some(r => r.arrivalHour !== undefined);
    const minDuration = durations.length ? Math.floor(Math.min(...durations)) : 0;

    for (const r of results) {
      stopCounts[Math.min(r.stops, 2)] = (stopCounts[Math.min(r.stops, 2)] ?? 0) + 1;
      airlineCounts[r.airlineCode] = (airlineCounts[r.airlineCode] ?? 0) + 1;
    }

    return {
      minPrice: Math.floor(Math.min(...prices)),
      maxPrice: Math.ceil(Math.max(...prices)),
      minDuration,
      maxDuration: Math.ceil(Math.max(...durations)),
      stopCounts,
      airlines: Object.entries(airlineCounts).sort((a, b) => b[1] - a[1]).slice(0, 8),
      hasHours,
      hasArrival,
    };
  }, [results]);

  function toggleStop(s: number) {
    const next = filters.stops.includes(s)
      ? filters.stops.filter(x => x !== s)
      : [...filters.stops, s];
    onChange({ ...filters, stops: next });
  }

  function toggleAirline(code: string) {
    const next = filters.airlines.includes(code)
      ? filters.airlines.filter(x => x !== code)
      : [...filters.airlines, code];
    onChange({ ...filters, airlines: next });
  }

  const activeCount = [
    filters.stops.length > 0,
    filters.maxPrice !== Infinity,
    filters.maxDurationMin !== Infinity,
    filters.depTimeFrom !== 0 || filters.depTimeTo !== 23,
    filters.arrTimeFrom !== 0 || filters.arrTimeTo !== 23,
    filters.airlines.length > 0,
  ].filter(Boolean).length;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between pb-3">
        <span className="text-base font-semibold text-slate-900">
          Filters {activeCount > 0 && <span className="text-brand">({activeCount})</span>}
        </span>
        {activeCount > 0 && (
          <button
            onClick={() => onChange(defaultFilters)}
            className="link text-sm"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Stops */}
      <Section title="Stops">
        {([0, 1, 2] as const).map(s => (
          <CheckRow
            key={s}
            label={s === 0 ? 'Nonstop' : s === 1 ? '1 stop' : '2+ stops'}
            count={stats.stopCounts[s] ?? 0}
            checked={filters.stops.includes(s)}
            onChange={() => toggleStop(s)}
          />
        ))}
      </Section>

      {/* Departure time */}
      {stats.hasHours && (
        <Section title="Departure time">
          <TimeRangeSlider
            from={filters.depTimeFrom}
            to={filters.depTimeTo}
            label="departure"
            onChange={(depTimeFrom, depTimeTo) => onChange({ ...filters, depTimeFrom, depTimeTo })}
          />
        </Section>
      )}

      {/* Arrival time */}
      {stats.hasArrival && (
        <Section title="Arrival time">
          <TimeRangeSlider
            from={filters.arrTimeFrom}
            to={filters.arrTimeTo}
            label="arrival"
            onChange={(arrTimeFrom, arrTimeTo) => onChange({ ...filters, arrTimeFrom, arrTimeTo })}
          />
        </Section>
      )}

      {/* Max price */}
      {stats.maxPrice > stats.minPrice && (
        <Section title="Max price">
          <RangeSlider
            label="Max price"
            min={stats.minPrice}
            max={stats.maxPrice}
            value={filters.maxPrice === Infinity ? stats.maxPrice : filters.maxPrice}
            onChange={v => onChange({ ...filters, maxPrice: v >= stats.maxPrice ? Infinity : v })}
            format={v => v >= stats.maxPrice ? 'Any' : formatPrice(v, 'USD')}
            isMax
          />
        </Section>
      )}

      {/* Max duration */}
      {stats.maxDuration > 0 && (
        <Section title="Max duration">
          <RangeSlider
            label="Max duration"
            min={0}
            max={stats.maxDuration}
            clampMin={stats.minDuration}
            value={filters.maxDurationMin === Infinity ? stats.maxDuration : Math.max(filters.maxDurationMin, stats.minDuration)}
            onChange={v => onChange({ ...filters, maxDurationMin: v >= stats.maxDuration ? Infinity : v })}
            format={v => v >= stats.maxDuration ? 'Any' : fmtDuration(v)}
            isMax
          />
        </Section>
      )}

      {/* Airlines */}
      {stats.airlines.length > 1 && (
        <Section title="Airlines">
          {stats.airlines.map(([code, count]) => (
            <CheckRow
              key={code}
              label={AIRLINE_NAMES[code] ?? (results.find(r => r.airlineCode === code)?.airline || code)}
              count={count}
              checked={filters.airlines.includes(code)}
              onChange={() => toggleAirline(code)}
            />
          ))}
        </Section>
      )}
    </div>
  );
}
