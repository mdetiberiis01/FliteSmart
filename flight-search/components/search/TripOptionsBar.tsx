'use client';

import { ChevronDown } from 'lucide-react';
import type { SearchParams } from '@/types/search';

interface Props {
  tripType: 'roundtrip' | 'oneway';
  travelers: number;
  cabinClass: NonNullable<SearchParams['cabinClass']>;
  onChange: (field: 'tripType' | 'travelers' | 'cabinClass', value: string | number) => void;
}

const CABINS = { economy: 'Economy', premium_economy: 'Premium economy', business: 'Business', first: 'First' };

export function TripOptionsBar({ tripType, travelers, cabinClass, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-1 -ml-2.5">
      <PlainSelect label="Trip type" value={tripType} onChange={(v) => onChange('tripType', v)}
        options={[['roundtrip', 'Round trip'], ['oneway', 'One way']]} />
      <PlainSelect label="Travelers" value={String(travelers)} onChange={(v) => onChange('travelers', Number(v))}
        options={Array.from({ length: 9 }, (_, i) => [String(i + 1), i ? `${i + 1} travelers` : '1 traveler'])} />
      <PlainSelect label="Cabin" value={cabinClass} onChange={(v) => onChange('cabinClass', v)}
        options={Object.entries(CABINS)} />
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
