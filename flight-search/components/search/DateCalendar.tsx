'use client';

import { DayPicker } from 'react-day-picker';
import { PickedDates, pickDay } from '@/lib/search/pick-dates';

const PICKED = '[&>button]:bg-brand [&>button]:text-white [&>button]:hover:bg-brand-dark';
const NAV_BUTTON = 'grid h-10 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 aria-disabled:opacity-30 aria-disabled:pointer-events-none';

const CLASS_NAMES = {
  root: 'w-full',
  month: 'grid grid-cols-[40px_1fr_40px] items-center',
  button_previous: NAV_BUTTON,
  button_next: NAV_BUTTON,
  chevron: 'w-5 h-5 fill-current',
  month_caption: 'text-center text-[15px] font-semibold text-slate-900',
  month_grid: 'col-span-3 w-full table-fixed border-collapse',
  weekday: 'h-7 text-xs font-medium text-slate-500',
  day: 'p-0 py-px',
  day_button: 'h-10 w-full rounded-lg text-[15px] tabular-nums text-slate-900 hover:bg-slate-100 focus-visible:relative focus-visible:z-10',
  today: '[&>button]:font-bold',
  disabled: '[&>button]:text-slate-300 [&>button]:pointer-events-none',
  range_start: `${PICKED} rounded-l-lg bg-brand-50`,
  range_middle: 'bg-brand-50',
  range_end: `${PICKED} rounded-r-lg bg-brand-50`,
};

const toDate = (day: string) => (day ? new Date(day.slice(0, 10) + 'T00:00:00') : undefined);
const toDay = (date: Date) => date.toLocaleDateString('en-CA');

interface Props extends PickedDates {
  /** One departure day instead of an earliest and a latest. */
  oneDate: boolean;
  onChange: (dates: PickedDates) => void;
}

export function DateCalendar({ start, end, oneDate, onChange }: Props) {
  const today = new Date();
  const from = toDate(start);
  const shared = {
    navLayout: 'around' as const,
    startMonth: today,
    defaultMonth: from && from > today ? from : today,
    disabled: { before: today },
  };
  const pick = (date: Date) => onChange(pickDay(toDay(date), { start, end }, oneDate));

  return oneDate ? (
    <DayPicker {...shared} mode="single" required selected={from} onSelect={(_, day) => pick(day)} classNames={{ ...CLASS_NAMES, selected: PICKED }} />
  ) : (
    <DayPicker {...shared} mode="range" required selected={from && { from, to: toDate(end || start) }} onSelect={(_, day) => pick(day)} classNames={CLASS_NAMES} />
  );
}
