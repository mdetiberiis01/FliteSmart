'use client';

import { SearchParams } from '@/types/search';

type Flexibility = SearchParams['flexibility'];

const OPTIONS: { value: Flexibility; label: string; detail: string }[] = [
  { value: 'anytime', label: 'Anytime', detail: 'All year' },
  { value: 'spring', label: 'Spring', detail: 'Mar to May' },
  { value: 'summer', label: 'Summer', detail: 'Jun to Aug' },
  { value: 'fall', label: 'Fall', detail: 'Sep to Nov' },
  { value: 'winter', label: 'Winter', detail: 'Dec to Feb' },
  { value: 'custom', label: 'Set dates', detail: 'Your range' },
];

function shortDate(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function flexibilityLabel(value: string, start?: string, end?: string): string {
  if (value === 'custom') return start && end ? `${shortDate(start)} – ${shortDate(end)}` : 'Set dates';
  return OPTIONS.find((o) => o.value === value)?.label ?? value;
}

interface Props {
  value: Flexibility;
  customStart?: string;
  customEnd?: string;
  onChange: (flexibility: Flexibility, start?: string, end?: string) => void;
}

export function DateFlexibilityPicker({ value, customStart, customEnd, onChange }: Props) {
  const today = new Date().toLocaleDateString('en-CA');
  return (
    <fieldset>
      <legend className="label">When do you want to leave?</legend>
      <div className="grid grid-cols-3 gap-2">
        {OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            aria-pressed={value === opt.value}
            onClick={() => onChange(opt.value)}
            className="choice h-auto py-2 text-left"
          >
            <span className="block">{opt.label}</span>
            <span className="block text-xs font-normal text-slate-500">{opt.detail}</span>
          </button>
        ))}
      </div>

      {value === 'custom' && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label>
            <span className="label">Earliest</span>
            <input
              type="date"
              min={today}
              value={customStart || ''}
              onChange={(e) => onChange('custom', e.target.value, customEnd && customEnd < e.target.value ? e.target.value : customEnd)}
              className="field px-3"
            />
          </label>
          <label>
            <span className="label">Latest</span>
            <input
              type="date"
              min={customStart || today}
              value={customEnd || ''}
              onChange={(e) => onChange('custom', customStart, e.target.value)}
              className="field px-3"
            />
          </label>
        </div>
      )}
    </fieldset>
  );
}
