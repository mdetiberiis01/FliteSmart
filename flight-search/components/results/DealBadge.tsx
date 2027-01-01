import { SearchResult } from '@/types/search';

interface Props {
  rating: SearchResult['dealRating'];
  percent: number | null;
}

export const RATINGS = {
  great: { label: 'Great deal', color: 'bg-emerald-50 text-emerald-800' },
  good: { label: 'Good deal', color: 'bg-emerald-50 text-emerald-800' },
  fair: { label: 'Fair price', color: 'bg-slate-100 text-slate-700' },
  'above-average': { label: 'Higher than usual', color: 'bg-amber-50 text-amber-800' },
  unknown: null,
};

/** Says how the fare compares with the lowest price in Google's recent history, about 60 days. */
export function DealBadge({ rating, percent }: Props) {
  const config = RATINGS[rating];
  if (!config) return null;
  const label = percent !== null && percent <= 0 ? 'Recent low' : config.label;
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-[13px] leading-5 font-semibold whitespace-nowrap ${config.color}`}>
      {label}
    </span>
  );
}
