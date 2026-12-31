'use client';

const PRESETS = [3, 5, 7, 10, 14, 21];

export function tripLengthLabel(days: number): string {
  return days === 1 ? '1 day' : `${days} days`;
}

export function TripLengthPicker({ value, onChange }: { value: number; onChange: (days: number) => void }) {
  return (
    <fieldset>
      <legend className="label">How long is your trip?</legend>
      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((days) => (
          <button key={days} type="button" aria-pressed={value === days} onClick={() => onChange(days)} className="choice">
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
          key={PRESETS.includes(value) ? 'preset' : 'custom'}
          defaultValue={PRESETS.includes(value) ? '' : value}
          onChange={(e) => {
            const days = parseInt(e.target.value, 10);
            if (days >= 1 && days <= 90 && !PRESETS.includes(days)) onChange(days);
          }}
          onBlur={(e) => {
            const days = parseInt(e.target.value, 10);
            if (days >= 1 && days <= 90) onChange(days);
          }}
          className="field h-10 w-20 text-center"
        />
      </label>
    </fieldset>
  );
}
