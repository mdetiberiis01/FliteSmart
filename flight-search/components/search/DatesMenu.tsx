'use client';

import { useSyncExternalStore } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { SearchParams } from '@/types/search';
import { DateFlexibilityPicker, DateVerb, flexibilityLabel } from './DateFlexibilityPicker';

/** Phones, held either way. A calendar needs more height than a menu under the field would have. */
const PHONE = '(max-width: 639px), (max-height: 500px)';

function useIsPhone(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(PHONE).matches,
    () => false
  );
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerClassName: string;
  flexibility: SearchParams['flexibility'];
  customStart?: string;
  customEnd?: string;
  oneDate: boolean;
  onOneDateChange?: (oneDate: boolean) => void;
  verb?: DateVerb;
  onChange: (flexibility: SearchParams['flexibility'], start?: string, end?: string) => void;
}

/** The "Leave" or "Check in" field: a sheet from the bottom of the screen on phones, and a menu elsewhere. */
export function DatesMenu({ open, onOpenChange, triggerClassName, flexibility, customStart, customEnd, oneDate, onOneDateChange, verb = 'leave', onChange }: Props) {
  const isPhone = useIsPhone();
  const custom = flexibility === 'custom';

  const trigger = (
    <span className="min-w-0">
      <span className="search-label">{verb === 'leave' ? 'Leave' : 'Check in'}</span>
      <span className="block text-[15px] font-medium text-slate-900 truncate">{flexibilityLabel(flexibility, customStart, customEnd)}</span>
    </span>
  );
  const picker = (
    <DateFlexibilityPicker
      value={flexibility}
      customStart={customStart}
      customEnd={customEnd}
      oneDate={oneDate}
      onOneDateChange={onOneDateChange}
      verb={verb}
      onChange={(value, start, end) => {
        onChange(value, start, end);
        if (value !== 'custom') onOpenChange(false);
      }}
    />
  );
  const done = custom && (
    <button type="button" disabled={!customStart || !customEnd} onClick={() => onOpenChange(false)} className="btn btn-primary w-full">
      Done
    </button>
  );

  if (isPhone) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger className={`search-field text-left ${triggerClassName}`}>{trigger}</DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          className="top-auto bottom-0 left-0 translate-x-0 translate-y-0 max-w-none sm:max-w-none max-h-[92dvh] flex flex-col gap-0 p-0 rounded-b-none rounded-t-2xl"
        >
          <DialogTitle className="px-4 pt-4 pb-3 text-base">When do you want to {verb}?</DialogTitle>
          <div className="overflow-y-auto overscroll-contain px-4 pb-4 [&_legend]:sr-only">{picker}</div>
          {done && <div className="border-t border-slate-200 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{done}</div>}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger className={`search-field text-left ${triggerClassName}`}>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={8}
        className={`${custom ? 'w-[min(600px,calc(100vw-2rem))]' : 'w-[380px]'} max-h-(--radix-popover-content-available-height) overflow-y-auto rounded-lg`}
      >
        {picker}
        {done && <div className="mt-3">{done}</div>}
      </PopoverContent>
    </Popover>
  );
}
