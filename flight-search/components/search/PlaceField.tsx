'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Globe, LocateFixed, MapPin, Plane } from 'lucide-react';
import { AutocompleteItem, PlaceType, useAutocomplete } from '@/hooks/useAutocomplete';

export interface PlaceOption {
  value: string; // airport code, or the name of a region or a place to stay
  label: string; // shown in the field once picked
  title: string;
  detail?: string;
  kind: 'airport' | 'city' | 'region';
}

interface Props {
  type: PlaceType;
  label: string;
  placeholder: string;
  value: string;
  displayName?: string;
  onChange: (value: string, label: string) => void;
  /** Shown before the person types. */
  suggestions?: PlaceOption[];
  allowLocate?: boolean;
  invalid?: boolean;
}

const ICONS = { airport: Plane, city: MapPin, region: Globe };

function toOption(r: AutocompleteItem): PlaceOption {
  if (r.category === 'region') return { value: r.name, label: r.name, title: r.name, detail: 'Region', kind: 'region' };
  if (!r.iataCode) return { value: r.name, label: r.name, title: r.cityName, detail: r.countryName, kind: 'city' };
  return {
    value: r.iataCode,
    label: `${r.cityName || r.name} (${r.iataCode})`,
    title: `${r.cityName || r.name} (${r.iataCode})`,
    detail: [r.cityName && r.name !== r.cityName ? r.name : '', r.countryName].filter(Boolean).join(', '),
    kind: r.category === 'airport' ? 'airport' : 'city',
  };
}

/** Airport, city or region picker. Leaving the field picks the best match for what was typed. */
export function PlaceField({ type, label, placeholder, value, displayName, onChange, suggestions = [], allowLocate, invalid }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<{ value: string; label: string } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');
  const { query, setQuery, results, isLoading, lookUp } = useAutocomplete(type);
  // Text the person left behind: still being looked up, or with no match to pick.
  const [left, setLeft] = useState<'' | 'checking' | 'unmatched'>('');
  // Read in handlers, where state from the last render can be out of date.
  const openRef = useRef(false);
  const visit = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const examples = type === 'stay' ? 'city or town' : 'city or airport';
  const typing = query.trim().length >= 2;
  const options: PlaceOption[] = typing ? results.map(toOption) : suggestions;
  const showMenu = open && (typing || suggestions.length > 0);
  const shownValue = value ? (picked?.value === value ? picked.label : displayName || value) : '';

  function show(isOpen: boolean) {
    openRef.current = isOpen;
    setOpen(isOpen);
  }

  function pick(option: PlaceOption) {
    setPicked({ value: option.value, label: option.label });
    onChange(option.value, option.label);
    setQuery('');
    setLeft('');
    show(false);
  }

  async function leave() {
    if (!openRef.current) return;
    show(false);
    if (!typing) { setQuery(''); return; }
    if (options[active]) { pick(options[active]); return; }

    // Clear the old place first, so that Search can't run with it while this one is looked up.
    onChange('', '');
    if (!isLoading) { setLeft('unmatched'); return; }
    setLeft('checking');
    const thisVisit = visit.current;
    const [best] = await lookUp(query);
    if (visit.current !== thisVisit) return;
    if (best) pick(toOption(best));
    else setLeft('unmatched');
  }

  // Phones don't always blur a field when a button is tapped, so this listens for the tap too.
  useEffect(() => {
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) leave();
    }
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  });

  // A late answer must not fill in a field that is gone, such as after switching to another tab.
  useEffect(() => () => { visit.current++; }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { show(true); return; }
      if (options.length) setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (e.key === 'Enter' && showMenu) {
      e.preventDefault();
      if (typing) leave();
      else if (options[active]) pick(options[active]);
    } else if (e.key === 'Escape') {
      setQuery('');
      show(false);
    }
  }

  function locate() {
    if (!navigator.geolocation) { setLocateError('Your browser can’t share your location'); return; }
    setLocating(true);
    setLocateError('');
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const res = await fetch(`/api/nearest-airport?lat=${coords.latitude}&lon=${coords.longitude}`);
          if (!res.ok) throw new Error();
          const airport = await res.json();
          const text = `${airport.name} (${airport.iataCode})`;
          setPicked({ value: airport.iataCode, label: text });
          onChange(airport.iataCode, text);
          setQuery('');
          setLeft('');
          show(false);
        } catch {
          setLocateError('We couldn’t find an airport near you');
        } finally {
          setLocating(false);
        }
      },
      () => { setLocateError('Location access is off'); setLocating(false); },
      { timeout: 10000 },
    );
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      <div
        className={`search-field ${invalid ? 'border-red-600' : ''}`}
        onClick={() => inputRef.current?.focus()}
      >
        <div className="flex-1 min-w-0">
          <label htmlFor={id} className="search-label">{label}</label>
          <input
            ref={inputRef}
            id={id}
            type="text"
            role="combobox"
            aria-expanded={showMenu}
            aria-controls={`${id}-list`}
            aria-activedescendant={showMenu && options[active] ? `${id}-${active}` : undefined}
            aria-autocomplete="list"
            aria-invalid={invalid || undefined}
            autoComplete="off"
            spellCheck={false}
            value={open || (left && !value) ? query : shownValue}
            placeholder={open && shownValue ? shownValue : placeholder}
            onFocus={() => { visit.current++; if (!left || value) setQuery(''); setLeft(''); setActive(0); show(true); }}
            onBlur={leave}
            onChange={(e) => { setQuery(e.target.value); setActive(0); show(true); }}
            onKeyDown={onKeyDown}
            className="block w-full bg-transparent text-[15px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-500 outline-none truncate"
          />
        </div>
        {allowLocate && !value && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); locate(); }}
            disabled={locating}
            aria-label="Use my location"
            title="Use my location"
            className="shrink-0 -mr-1.5 w-9 h-9 grid place-items-center rounded-md text-slate-500 hover:text-brand hover:bg-slate-100"
          >
            <LocateFixed className={`w-[18px] h-[18px] ${locating ? 'animate-pulse' : ''}`} />
          </button>
        )}
      </div>

      {left === 'unmatched' && !value && (
        <p role="alert" className="mt-1 text-[13px] text-red-700">No match for “{query}”. Choose a {examples} from the list.</p>
      )}
      {locateError && <p role="alert" className="mt-1 text-[13px] text-red-700">{locateError}</p>}

      {showMenu && (
        <div className="menu-surface absolute z-50 left-0 top-full mt-1 w-full min-w-[min(340px,calc(100vw-2rem))] max-h-80 overflow-y-auto py-1.5">
          {!typing && <p className="px-3.5 pt-1.5 pb-1 text-[13px] font-medium text-slate-500">Open to ideas?</p>}
          {typing && isLoading && <p className="px-3.5 py-2.5 text-sm text-slate-600">Searching…</p>}
          {typing && !isLoading && options.length === 0 && (
            <p className="px-3.5 py-2.5 text-sm text-slate-600">No matches for “{query}”. Try {type === 'stay' ? 'a city or town nearby' : 'a city or airport code'}.</p>
          )}
          <ul id={`${id}-list`} role="listbox" aria-label={label}>
            {!(typing && isLoading) && options.map((option, i) => {
              const Icon = ICONS[option.kind];
              return (
                <li
                  key={`${option.value}-${i}`}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => { e.preventDefault(); pick(option); inputRef.current?.blur(); }}
                  className={`flex items-center gap-3 px-3.5 py-2 cursor-pointer ${i === active ? 'bg-slate-100' : ''}`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0 text-slate-500" />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium text-slate-900 truncate">{option.title}</span>
                    {option.detail && <span className="block text-[13px] text-slate-500 truncate">{option.detail}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
