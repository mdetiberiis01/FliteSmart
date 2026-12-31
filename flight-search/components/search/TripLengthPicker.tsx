'use client';

import { useState } from 'react';

const PRESETS = [3, 5, 7, 10, 14, 21];

export function tripLengthLabel(days: number): string {
  return days === 1 ? '1 day' : `${days} days`;
}

interface Props {
  value: number;
  onChange: (days: number) => void;
  /** Called when a preset is picked or Enter is pressed, so a popover can close. */
  onDone?: () => void;
}

export function TripLengthPicker({ value, onChange, onDone }: Props) {
  // What is being typed. While it is null, the field shows the saved value.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <fieldset>
      <legend className="label">How long is your trip?</legend>
      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((days) => (
          <button key={days} type="button" aria-pressed={value === days} onClick={() => { setDraft(null); onChange(days); onDone?.(); }} className="choice">
            {days} days
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-700">
        Other length (1 to 90 days)
        <input
          type="number"
          min={1}
          max={90}
          value={draft ?? (PRESETS.includes(value) ? '' : value)}
          onChange={(e) => {
            setDraft(e.target.value);
            const days = parseInt(e.target.value, 10);
            if (days >= 1) onChange(Math.min(days, 90));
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
