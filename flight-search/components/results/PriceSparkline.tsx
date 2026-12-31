'use client';

import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PricePoint } from '@/types/search';
import { formatPrice } from '@/lib/utils/format-price';

function monthName(month: string, style: 'short' | 'long' = 'short'): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', style === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' });
}

export function PriceSparkline({ data }: { data: PricePoint[] }) {
  // Providers can send several prices for a month, so plot the lowest.
  const byMonth = new Map<string, number>();
  for (const p of data ?? []) byMonth.set(p.month, Math.min(p.price, byMonth.get(p.month) ?? Infinity));
  const points = [...byMonth].sort(([a], [b]) => a.localeCompare(b)).map(([month, price]) => ({ month, price }));

  if (points.length < 2) return <p className="text-sm text-slate-600">Not enough price history for this route yet.</p>;

  return (
    <div className="h-28">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 6, right: 14, bottom: 0, left: 0 }}>
          <XAxis dataKey="month" tickFormatter={(m: string) => monthName(m)} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} interval="preserveStartEnd" minTickGap={24} />
          <YAxis width={48} domain={['auto', 'auto']} tickCount={3} tickFormatter={(v: number) => `$${v}`} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={false} />
          <Area type="monotone" dataKey="price" stroke="var(--brand)" strokeWidth={2} fill="var(--brand-50)" dot={false} isAnimationActive={false} />
          <Tooltip
            content={({ active, payload }) => active && payload?.length ? (
              <div className="menu-surface px-2.5 py-1.5 text-[13px]">
                <span className="text-slate-600">{monthName(payload[0].payload.month, 'long')}</span>{' '}
                <span className="font-semibold text-slate-900">{formatPrice(payload[0].value as number)}</span>
              </div>
            ) : null}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
