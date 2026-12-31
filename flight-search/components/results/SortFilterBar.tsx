'use client';

import { LayoutGrid, List } from 'lucide-react';

export type SortKey = 'price' | 'deal' | 'duration' | 'date' | 'stops';
export type ViewMode = 'tiles' | 'list';

export interface SortTab { key: SortKey; label: string; hint: string }

interface Props {
  tabs: SortTab[];
  sortBy: SortKey;
  onSortChange: (key: SortKey) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

/** The main sorts show what each one gets you; the rest sit in a menu. */
export function SortFilterBar({ tabs, sortBy, onSortChange, viewMode, onViewModeChange }: Props) {
  const inMenu = !tabs.some((t) => t.key === sortBy);
  return (
    <div className="panel flex items-stretch mb-3 overflow-hidden">
      <div role="group" aria-label="Sort by" className="flex flex-1 min-w-0 divide-x divide-slate-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={sortBy === tab.key}
            onClick={() => onSortChange(tab.key)}
            className="flex-1 min-w-0 px-2 sm:px-4 py-2.5 text-left border-b-[3px] border-b-transparent hover:bg-slate-50 aria-pressed:border-b-brand aria-pressed:bg-brand-50"
          >
            <span className="block text-sm font-semibold text-slate-900 truncate">{tab.label}</span>
            <span className="block text-[13px] text-slate-600 tabular-nums truncate">{tab.hint}</span>
          </button>
        ))}
      </div>
      <div className="hidden sm:flex items-center gap-2 px-3 border-l border-slate-200">
        <select
          aria-label="More sort options"
          value={inMenu ? sortBy : ''}
          onChange={(e) => onSortChange(e.target.value as SortKey)}
          className="h-9 rounded-md bg-transparent px-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          <option value="" disabled>More sorts</option>
          <option value="date">Soonest</option>
          <option value="stops">Fewest stops</option>
        </select>
        {([['list', 'List view', List], ['tiles', 'Grid view', LayoutGrid]] as const).map(([mode, label, Icon]) => (
          <button
            key={mode}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={viewMode === mode}
            onClick={() => onViewModeChange(mode)}
            className="w-9 h-9 grid place-items-center rounded-md text-slate-500 hover:bg-slate-100 aria-pressed:text-brand aria-pressed:bg-brand-50"
          >
            <Icon className="w-[18px] h-[18px]" />
          </button>
        ))}
      </div>
    </div>
  );
}
