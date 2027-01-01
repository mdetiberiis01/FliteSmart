'use client';

import { ChevronDown } from 'lucide-react';
import type { SearchMode, SearchParams } from '@/types/search';

interface Props {
  mode: SearchMode;
  tripType: 'roundtrip' | 'oneway';
  travelers: number;
  cabinClass: NonNullable<SearchParams['cabinClass']>;
  hotelStars: number;
  onChange: (field: 'tripType' | 'travelers' | 'cabinClass' | 'hotelStars', value: string | number) => void;
}

const CABINS = { economy: 'Economy', premium_economy: 'Premium economy', business: 'Business', first: 'First' };
const STARS = [['0', 'Any hotel'], ['3', '3+ stars'], ['4', '4+ stars'], ['5', '5 stars']];

export function TripOptionsBar({ mode, tripType, travelers, cabinClass, hotelStars, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-1 -ml-2.5">
      {/* A flight + hotel trip is always a round trip. */}
      {mode === 'flights' && (
        <PlainSelect label="Trip type" value={tripType} onChange={(v) => onChange('tripType', v)}
          options={[['roundtrip', 'Round trip'], ['oneway', 'One way']]} />
      )}
      <PlainSelect label="Travelers" value={String(travelers)} onChange={(v) => onChange('travelers', Number(v))}
        options={Array.from({ length: 9 }, (_, i) => [String(i + 1), i ? `${i + 1} travelers` : '1 traveler'])} />
      {mode !== 'hotels' && (
        <PlainSelect label="Cabin" value={cabinClass} onChange={(v) => onChange('cabinClass', v)}
          options={Object.entries(CABINS)} />
      )}
      {mode !== 'flights' && (
        <PlainSelect label="Hotel class" value={String(hotelStars)} onChange={(v) => onChange('hotelStars', Number(v))}
          options={STARS} />
      )}
    </div>
  );
}

function PlainSelect({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  const text = options.find(([v]) => v === value)?.[1];
  return (
    <span className="relative inline-flex items-center gap-1 h-9 px-2.5 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-100 focus-within:outline-2 focus-within:outline-brand">
      <span aria-hidden="true">{text}</span>
      <ChevronDown className="w-4 h-4 text-slate-500" aria-hidden="true" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 w-full opacity-0">
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </span>
  );
}
