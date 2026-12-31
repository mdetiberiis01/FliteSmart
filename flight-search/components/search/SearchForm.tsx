'use client';

import { useState } from 'react';
import { ArrowLeftRight, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useSearchForm } from '@/hooks/useSearchForm';
import { OriginInput } from './OriginInput';
import { DestinationInput } from './DestinationInput';
import { DateFlexibilityPicker, flexibilityLabel } from './DateFlexibilityPicker';
import { TripLengthPicker, tripLengthLabel } from './TripLengthPicker';
import { TripOptionsBar } from './TripOptionsBar';

interface Props {
  hook: ReturnType<typeof useSearchForm>;
}

/** The one search bar, used on the homepage and above the results. */
export function SearchForm({ hook }: Props) {
  const { form, updateField, handleSubmit, error } = hook;
  const [datesOpen, setDatesOpen] = useState(false);
  const [lengthOpen, setLengthOpen] = useState(false);
  const oneWay = form.tripType === 'oneway';
  // Only an airport can be a starting point, so regions and "anywhere" can't be swapped.
  const canSwap = Boolean(form.origin) && /^[A-Z]{3}$/.test(form.destination);

  function swap() {
    updateField('origin', form.destination);
    updateField('originName', form.destinationLabel || form.destination);
    updateField('destination', form.origin);
    updateField('destinationLabel', form.originName || form.origin);
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Search flights">
      <TripOptionsBar
        tripType={form.tripType ?? 'roundtrip'}
        travelers={form.travelers ?? 1}
        cabinClass={form.cabinClass ?? 'economy'}
        onChange={(field, value) => updateField(field, value as never)}
      />

      <div className={`mt-2 grid gap-2 grid-cols-2 ${oneWay ? 'lg:grid-cols-[1fr_1fr_190px_auto]' : 'lg:grid-cols-[1fr_1fr_170px_130px_auto]'}`}>
        <div className="relative col-span-2 grid gap-2 lg:grid-cols-2">
          <OriginInput
            value={form.origin}
            displayName={form.originName || ''}
            invalid={Boolean(error) && !form.origin}
            onChange={(code, name) => { updateField('origin', code); updateField('originName', name); }}
          />
          <DestinationInput
            value={form.destination}
            displayName={form.destinationLabel}
            invalid={Boolean(error) && !form.destination}
            onChange={(value, label) => { updateField('destination', value); updateField('destinationLabel', label); }}
          />
          {canSwap && (
            <button
              type="button"
              onClick={swap}
              aria-label="Swap from and to"
              title="Swap from and to"
              className="absolute z-10 right-4 lg:right-auto lg:left-1/2 top-1/2 -translate-y-1/2 lg:-translate-x-1/2 w-9 h-9 lg:w-7 lg:h-7 grid place-items-center rounded-full border border-slate-300 bg-white text-slate-700 hover:border-brand hover:text-brand"
            >
              <ArrowLeftRight className="w-4 h-4 lg:w-3.5 lg:h-3.5 rotate-90 lg:rotate-0" />
            </button>
          )}
        </div>

        <Popover open={datesOpen} onOpenChange={setDatesOpen}>
          <PopoverTrigger className={`search-field text-left ${oneWay ? 'col-span-2 lg:col-span-1' : ''}`}>
            <span className="min-w-0">
              <span className="search-label">Leave</span>
              <span className="block text-[15px] font-medium text-slate-900 truncate">
                {flexibilityLabel(form.flexibility, form.customDateStart, form.customDateEnd)}
              </span>
            </span>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[min(380px,calc(100vw-2rem))] rounded-lg">
            <DateFlexibilityPicker
              value={form.flexibility}
              customStart={form.customDateStart}
              customEnd={form.customDateEnd}
              onChange={(flexibility, start, end) => {
                updateField('flexibility', flexibility);
                if (start !== undefined) updateField('customDateStart', start);
                if (end !== undefined) updateField('customDateEnd', end);
                if (flexibility !== 'custom') setDatesOpen(false);
              }}
            />
            {form.flexibility === 'custom' && (
              <button type="button" onClick={() => setDatesOpen(false)} className="btn btn-primary btn-sm w-full mt-3">Done</button>
            )}
          </PopoverContent>
        </Popover>

        {!oneWay && (
          <Popover open={lengthOpen} onOpenChange={setLengthOpen}>
            <PopoverTrigger className="search-field text-left">
              <span className="min-w-0">
                <span className="search-label">Trip length</span>
                <span className="block text-[15px] font-medium text-slate-900 truncate">{tripLengthLabel(form.tripDays ?? 7)}</span>
              </span>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(320px,calc(100vw-2rem))] rounded-lg">
              <TripLengthPicker value={form.tripDays ?? 7} onChange={(days) => updateField('tripDays', days)} onDone={() => setLengthOpen(false)} />
            </PopoverContent>
          </Popover>
        )}

        <button type="submit" className="btn btn-primary h-14 px-7 col-span-2 lg:col-span-1">
          <Search className="w-[18px] h-[18px]" aria-hidden="true" />
          Search
        </button>
      </div>

      {error && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{error}</p>}
    </form>
  );
}
