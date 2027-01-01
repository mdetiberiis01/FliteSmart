'use client';

import dynamic from 'next/dynamic';
import { SearchResult } from '@/types/search';
import { formatPrice } from '@/lib/utils/format-price';

// The chart library is large, so it loads when a history is opened.
const PriceSparkline = dynamic(() => import('./PriceSparkline').then((m) => m.PriceSparkline), {
  ssr: false,
  loading: () => <div className="h-28" />,
});

/** Twelve months of prices, with the numbers that explain the deal rating. */
export function PriceHistory({ result }: { result: SearchResult }) {
  const facts = [
    ['This fare', result.price],
    ['12-month low', result.historicalLow],
    ['12-month average', result.avg12m],
  ].filter(([, value]) => value) as [string, number][];

  return (
    <div className="grid sm:grid-cols-[190px_1fr] gap-4 sm:gap-6">
      <dl className="space-y-1.5 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-slate-600">{label}</dt>
            <dd className="font-semibold text-slate-900 tabular-nums">{formatPrice(value, result.currency)}</dd>
          </div>
        ))}
      </dl>
      <PriceSparkline data={result.priceHistory} />
    </div>
  );
}
