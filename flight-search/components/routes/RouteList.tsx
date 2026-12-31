import Link from 'next/link';
import { CityRouteSummary } from '@/lib/routes/summarize';
import { formatPrice } from '@/lib/utils/format-price';

export function RouteList({ routes }: { routes: CityRouteSummary[] }) {
  return (
    <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {routes.map(({ route, minPrice }) => (
        <li key={route.slug}>
          <Link
            href={`/flights/${route.slug}`}
            className="panel h-full px-4 py-3 flex items-baseline justify-between gap-3 hover:border-slate-400"
          >
            <span className="font-medium text-navy">{route.from.name} to {route.to.name}</span>
            <span className="text-sm text-slate-600 whitespace-nowrap">from {formatPrice(minPrice)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
