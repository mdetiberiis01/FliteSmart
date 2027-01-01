'use client';

import { useState } from 'react';
import { PricePoint } from '@/types/search';
import { formatDay } from '@/lib/utils/format-date';
import { formatPrice } from '@/lib/utils/format-price';

/** Round price steps that give two to four lines across the chart. */
function priceTicks(min: number, max: number): number[] {
  const rough = Math.max(max - min, 10) / 2;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => n >= rough)!;
  const ticks: number[] = [];
  for (let t = Math.floor(min / step) * step; ; t += step) {
    ticks.push(t);
    if (t >= max) return ticks;
  }
}

/** What a trip has cost over time. Lines stretch to fit, so the words around them are HTML. */
export function PriceTrend({ data, className = 'h-32' }: { data: PricePoint[]; className?: string }) {
  const [active, setActive] = useState<number | null>(null);

  // Some providers give months instead of days, and can repeat one, so keep the lowest.
  const byDate = new Map<string, number>();
  for (const p of data ?? []) {
    const date = p.date ?? `${p.month}-01`;
    byDate.set(date, Math.min(p.price, byDate.get(date) ?? Infinity));
  }
  const points = [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, price]) => ({ date, price }));
  if (points.length < 2) return <p className="text-sm text-slate-600">Not enough price history for this route yet.</p>;

  const prices = points.map((p) => p.price);
  const low = prices.lastIndexOf(Math.min(...prices));
  const ticks = priceTicks(Math.min(...prices), Math.max(...prices));
  const [bottom, top] = [ticks[0], ticks[ticks.length - 1]];
  const start = Date.parse(points[0].date);
  const span = Date.parse(points[points.length - 1].date) - start;
  const x = (i: number) => ((Date.parse(points[i].date) - start) / span) * 100;
  const y = (price: number) => (1 - (price - bottom) / (top - bottom)) * 100;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(p.price).toFixed(2)}`).join('');

  const daily = (data ?? []).some((p) => p.date);
  const label = (date: string) => formatDay(date, daily ? { month: 'short', day: 'numeric' } : { month: 'short', year: 'numeric' });
  const shown = active ?? low;

  function follow(e: React.PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * 100;
    setActive(points.reduce((best, _, i) => (Math.abs(x(i) - at) < Math.abs(x(best) - at) ? i : best), 0));
  }

  return (
    <div
      role="img"
      aria-label={`Prices from ${label(points[0].date)} to ${label(points[points.length - 1].date)}. Lowest ${formatPrice(prices[low])} on ${label(points[low].date)}, latest ${formatPrice(prices[prices.length - 1])}.`}
      className="text-xs leading-4 text-slate-600 tabular-nums"
    >
      <div className="flex pt-7 pr-2">
        <div className={`relative w-12 shrink-0 ${className}`}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-2 -translate-y-1/2" style={{ top: `${y(t)}%` }}>{formatPrice(t)}</span>
          ))}
        </div>
        <div className={`relative flex-1 min-w-0 touch-pan-y ${className}`} onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setActive(null)}>
          {ticks.map((t) => <span key={t} className="absolute inset-x-0 border-t border-slate-200" style={{ top: `${y(t)}%` }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible">
            <path d={`${line}L100 100L0 100Z`} fill="var(--brand)" opacity="0.08" />
            <path d={line} fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="absolute -top-2 bottom-0 border-l border-slate-400" style={{ left: `${x(shown)}%` }} />
          <span
            className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand ring-2 ring-white"
            style={{ left: `${x(shown)}%`, top: `${y(points[shown].price)}%` }}
          />
          <span
            className="absolute bottom-full mb-2 whitespace-nowrap text-[13px] leading-5"
            style={{ left: `${x(shown)}%`, transform: `translateX(-${x(shown)}%)` }}
          >
            <span className="font-semibold text-slate-900">{formatPrice(points[shown].price)}</span>{' '}
            {shown === low ? 'lowest, ' : ''}{label(points[shown].date)}
          </span>
        </div>
      </div>
      <div className="flex justify-between pl-12 pr-2 pt-2">
        <span>{label(points[0].date)}</span>
        <span>{label(points[points.length - 1].date)}</span>
      </div>
    </div>
  );
}
