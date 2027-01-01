'use client';

import { useState } from 'react';
import { ArrowLeftRight, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useSearchForm } from '@/hooks/useSearchForm';
import { MAX_NIGHTS } from '@/lib/hotels/totals';
import { airportFor, isStayPlace } from '@/lib/search/stay-place';
import type { SearchMode } from '@/types/search';
import { ModeTabs } from './ModeTabs';
import { OriginInput } from './OriginInput';
import { DestinationInput } from './DestinationInput';
import { DatesMenu } from './DatesMenu';
import { TripLengthPicker, tripLengthLabel } from './TripLengthPicker';
import { TripOptionsBar } from './TripOptionsBar';

interface Props {
  hook: ReturnType<typeof useSearchForm>;
}

// Written out in full, because Tailwind only finds whole class names.
const COLUMNS = {
  hotels: 'lg:grid-cols-[2fr_170px_130px_auto]',
  oneway: 'lg:grid-cols-[1fr_1fr_190px_auto]',
  roundtrip: 'lg:grid-cols-[1fr_1fr_170px_130px_auto]',
};

const FORM_NAMES: Record<SearchMode, string> = {
  flights: 'Search flights',
  hotels: 'Search hotels',
  combo: 'Search flights and hotels',
};

/** The one search bar, used on the homepage and above the results. */
export function SearchForm({ hook }: Props) {
  const { form, updateField, fillDestination, handleSubmit, error } = hook;
  const [datesOpen, setDatesOpen] = useState(false);
  const [lengthOpen, setLengthOpen] = useState(false);
  const mode = form.mode ?? 'flights';
  const hotelsOnly = mode === 'hotels';
  const oneWay = mode === 'flights' && form.tripType === 'oneway';
  // Round-trip flights always search a range.
  const allowsOneDate = oneWay || mode !== 'flights';
  const unit = hotelsOnly ? 'night' : 'day';
  const [oneDate, setOneDate] = useState(
    allowsOneDate && form.flexibility === 'custom' && Boolean(form.customDateStart) && form.customDateStart === form.customDateEnd
  );
  // Only an airport can be a starting point, so regions and "anywhere" can't be swapped.
  const canSwap = !hotelsOnly && Boolean(form.origin) && /^[A-Z]{3}$/.test(form.destination);

  function changeMode(next: SearchMode) {
    updateField('mode', next);
    // Flights need an airport, and a place picked for hotels may not have one.
    if (next !== 'hotels' && isStayPlace(form.destination)) {
      const place = form.destination;
      updateField('destination', '');
      updateField('destinationLabel', '');
      airportFor(place).then((airport) => { if (airport) fillDestination(airport); });
    }
    if (next === 'flights' && form.tripType !== 'oneway') setOneDate(false);
  }

  function swap() {
    updateField('origin', form.destination);
    updateField('originName', form.destinationLabel || form.destination);
    updateField('destination', form.origin);
    updateField('destinationLabel', form.originName || form.origin);
  }

  function submit(e: React.FormEvent) {
    handleSubmit(e);
    const datesMissing = form.flexibility === 'custom' && !(form.customDateStart && form.customDateEnd);
    if ((form.origin || hotelsOnly) && form.destination && datesMissing) setDatesOpen(true);
  }

  return (
    <form onSubmit={submit} noValidate aria-label={FORM_NAMES[mode]}>
      <ModeTabs value={mode} onChange={changeMode} />
      <div className="mt-1">
        <TripOptionsBar
          mode={mode}
          hotelStars={form.hotelStars ?? 0}
          tripType={form.tripType ?? 'roundtrip'}
          travelers={form.travelers ?? 1}
          cabinClass={form.cabinClass ?? 'economy'}
          onChange={(field, value) => {
            updateField(field, value as never);
            if (value === 'roundtrip') setOneDate(false);
          }}
        />
      </div>

      <div className={`mt-1 sm:mt-2 grid gap-2 grid-cols-2 ${COLUMNS[hotelsOnly ? 'hotels' : oneWay ? 'oneway' : 'roundtrip']}`}>
        <div className={`relative grid gap-2 ${hotelsOnly ? 'col-span-2 lg:col-span-1' : 'col-span-2 lg:grid-cols-2'}`}>
          {!hotelsOnly && (
            <OriginInput
              value={form.origin}
              displayName={form.originName || ''}
              invalid={Boolean(error) && !form.origin}
              onChange={(code, name) => { updateField('origin', code); updateField('originName', name); }}
            />
          )}
          <DestinationInput
            key={hotelsOnly ? 'stay' : 'airport'}
            forHotels={hotelsOnly}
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

        <DatesMenu
          open={datesOpen}
          onOpenChange={setDatesOpen}
          triggerClassName={oneWay ? 'col-span-2 lg:col-span-1' : ''}
          flexibility={form.flexibility}
          customStart={form.customDateStart}
          customEnd={form.customDateEnd}
          oneDate={oneDate}
          onOneDateChange={allowsOneDate ? setOneDate : undefined}
          verb={hotelsOnly ? 'check in' : 'leave'}
          onChange={(flexibility, start, end) => {
            updateField('flexibility', flexibility);
            if (start !== undefined) updateField('customDateStart', start);
            if (end !== undefined) updateField('customDateEnd', end);
          }}
        />

        {!oneWay && (
          <Popover open={lengthOpen} onOpenChange={setLengthOpen}>
            <PopoverTrigger className="search-field text-left">
              <span className="min-w-0">
                <span className="search-label">{hotelsOnly ? 'Nights' : 'Trip length'}</span>
                <span className="block text-[15px] font-medium text-slate-900 truncate">{tripLengthLabel(form.tripDays ?? 7, unit)}</span>
              </span>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(320px,calc(100vw-2rem))] rounded-lg">
              <TripLengthPicker
                value={form.tripDays ?? 7}
                onChange={(days) => updateField('tripDays', days)}
                onDone={() => setLengthOpen(false)}
                unit={unit}
                max={mode === 'flights' ? undefined : MAX_NIGHTS}
              />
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
