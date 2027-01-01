'use client';

import { BedDouble, Luggage, Plane } from 'lucide-react';
import type { SearchMode } from '@/types/search';

const MODES: { value: SearchMode; label: string; Icon: typeof Plane }[] = [
  { value: 'flights', label: 'Flights', Icon: Plane },
  { value: 'hotels', label: 'Hotels', Icon: BedDouble },
  { value: 'combo', label: 'Flight + hotel', Icon: Luggage },
];

export function ModeTabs({ value, onChange }: { value: SearchMode; onChange: (mode: SearchMode) => void }) {
  return (
    <div role="group" aria-label="What to search for" className="flex gap-1 border-b border-slate-200">
      {MODES.map(({ value: mode, label, Icon }) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
          className="-mb-px h-11 inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 border-b-[3px] border-transparent text-sm sm:text-[15px] font-semibold whitespace-nowrap text-slate-600 hover:text-slate-900 aria-pressed:border-brand aria-pressed:text-brand"
        >
          <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
