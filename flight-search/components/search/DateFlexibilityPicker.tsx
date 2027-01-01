'use client';

import dynamic from 'next/dynamic';
import { SearchParams } from '@/types/search';

// Only needed for "Set dates", so it loads when that is chosen.
const DateCalendar = dynamic(() => import('./DateCalendar').then((m) => m.DateCalendar), {
  ssr: false,
  loading: () => <div className="h-[278px]" />,
});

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
  if (value === 'custom') {
    if (!start) return 'Set dates';
    if (start === end) return shortDate(start);
    return `${shortDate(start)} – ${end ? shortDate(end) : '…'}`;
  }
  return OPTIONS.find((o) => o.value === value)?.label ?? value;
}

/** What happens on the day picked. */
export type DateVerb = 'leave' | 'check in';

/** Tells the person what to tap next, or what they have picked. */
function datePrompt(start: string, end: string, oneDate: boolean, verb: DateVerb): string {
  const doing = verb === 'leave' ? 'Leaving' : 'Checking in';
  if (!start) return oneDate ? `Pick the day you ${verb}` : `Pick the earliest day you could ${verb}`;
  if (!end) return `Now pick the latest day you could ${verb}`;
  if (start === end) return `${doing} ${shortDate(start)}`;
  // Search checks ranges from 3 days ahead, and single days at any time.
  const firstSearched = new Date();
  firstSearched.setDate(firstSearched.getDate() + 3);
  if (end < firstSearched.toLocaleDateString('en-CA')) return `To ${verb} in the next 3 days, pick a single day`;
  return `${doing} between ${shortDate(start)} and ${shortDate(end)}`;
}

interface Props {
  value: Flexibility;
  customStart?: string;
  customEnd?: string;
  /** An empty string clears a date, and undefined leaves it as it is. */
  onChange: (flexibility: Flexibility, start?: string, end?: string) => void;
  /** Leaving on one exact date. The checkbox only shows when `onOneDateChange` is given. */
  oneDate?: boolean;
  onOneDateChange?: (oneDate: boolean) => void;
  verb?: DateVerb;
}

export function DateFlexibilityPicker({ value, customStart, customEnd, onChange, oneDate = false, onOneDateChange, verb = 'leave' }: Props) {
  const start = customStart?.slice(0, 10) ?? '';
  const end = customEnd?.slice(0, 10) ?? '';
  const custom = value === 'custom';

  function toggleOneDate(checked: boolean) {
    onOneDateChange?.(checked);
    // One date is a range that starts and ends on the same day. Going back to a range asks for its end.
    onChange('custom', start, checked ? start : '');
  }

  return (
    <fieldset className="@container min-w-0">
      <legend className="label">When do you want to {verb}?</legend>
      <div className={custom ? 'grid gap-4 @lg:grid-cols-[190px_1fr] @lg:gap-6' : ''}>
        <div>
          <div className={`grid grid-cols-3 gap-2 ${custom ? '@lg:grid-cols-1' : ''}`}>
            {OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={value === opt.value}
                onClick={() => {
                  if (opt.value !== 'custom') onOneDateChange?.(false);
                  onChange(opt.value);
                }}
                className={`choice h-auto min-h-10 text-left ${custom ? 'py-1' : 'py-2'}`}
              >
                <span className="block">{opt.label}</span>
                {/* Makes room for the calendar on a phone. */}
                <span className={`text-xs font-normal text-slate-500 ${custom ? 'hidden @lg:block' : 'block'}`}>
                  {opt.value === 'custom' && oneDate ? 'One date' : opt.detail}
                </span>
              </button>
            ))}
          </div>
          {onOneDateChange && (
            <label className="mt-2 -mb-2 flex items-center gap-2.5 min-h-11 text-[15px] text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={oneDate}
                onChange={(e) => toggleOneDate(e.target.checked)}
                className="w-5 h-5 shrink-0 accent-brand"
              />
              {verb === 'leave' ? 'Leave' : 'Check in'} on one date
            </label>
          )}
        </div>

        {custom && (
          <div>
            <p role="status" className="mb-1 text-[15px] font-semibold text-navy">{datePrompt(start, end, oneDate, verb)}</p>
            <DateCalendar start={start} end={end} oneDate={oneDate} onChange={(d) => onChange('custom', d.start, d.end)} />
          </div>
        )}
      </div>
    </fieldset>
  );
}
