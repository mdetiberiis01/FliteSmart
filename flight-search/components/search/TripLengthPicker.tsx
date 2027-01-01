'use client';

import { useState } from 'react';

const PRESETS = [3, 5, 7, 10, 14, 21];

/** A hotel stay is counted in nights, and anything with a flight in days. */
type Unit = 'day' | 'night';

export function tripLengthLabel(length: number, unit: Unit = 'day'): string {
  return length === 1 ? `1 ${unit}` : `${length} ${unit}s`;
}

interface Props {
  value: number;
  onChange: (days: number) => void;
  /** Called when a preset is picked or Enter is pressed, so a popover can close. */
  onDone?: () => void;
  unit?: Unit;
  max?: number;
}

export function TripLengthPicker({ value, onChange, onDone, unit = 'day', max = 90 }: Props) {
  // What is being typed. While it is null, the field shows the saved value.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <fieldset>
      <legend className="label">{unit === 'night' ? 'How long is your stay?' : 'How long is your trip?'}</legend>
      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((days) => (
          <button key={days} type="button" aria-pressed={value === days} onClick={() => { setDraft(null); onChange(days); onDone?.(); }} className="choice">
            {tripLengthLabel(days, unit)}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-700">
        Other length (1 to {max} {unit}s)
        <input
          type="number"
          min={1}
          max={max}
          value={draft ?? (PRESETS.includes(value) ? '' : value)}
          onChange={(e) => {
            setDraft(e.target.value);
            const days = parseInt(e.target.value, 10);
            if (days >= 1) onChange(Math.min(days, max));
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !onDone) return;
            e.preventDefault();
            onDone();
          }}
          className="field h-10 w-20 text-center"
        />
      </label>
    </fieldset>
  );
}
