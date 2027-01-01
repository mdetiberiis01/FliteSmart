import Link from 'next/link';
import { PriceTrend } from '@/components/charts/PriceTrend';
import { DealBadge } from '@/components/results/DealBadge';
import type { MonthPrices, PriceExample } from '@/lib/home/highlights';
import { dealRating } from '@/lib/utils/deal-rating';
import { formatDay, formatTrip, stopsLabel } from '@/lib/utils/format-date';
import { formatPrice } from '@/lib/utils/format-price';

/** Shows what the product does with real fares. Each picture is left out when there is no data for it. */
export function ProductTour({ example, monthPrices }: { example: PriceExample | null; monthPrices: MonthPrices | null }) {
  return (
    <section className="bg-brand-50">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-12 md:py-20 space-y-12 md:space-y-20">
        <div className={example ? 'grid lg:grid-cols-[5fr_7fr] gap-6 lg:gap-14 items-center' : ''}>
          <Words title="Know if the price is good">
            A fare on its own doesn’t tell you much. Google fares come with what the same trip has cost over about the last 60 days, so you can
            tell a real deal from a normal price.
          </Words>
          {example && <HistoryCard example={example} />}
        </div>

        <div className="grid lg:grid-cols-2 gap-12 lg:gap-14">
          <div className="flex flex-col gap-6">
            <Words title="Find the cheapest month">
              Search a season or the whole year. We check flight and hotel prices across it and show the cheapest we find each month.
            </Words>
            {monthPrices && <MonthsCard {...monthPrices} />}
          </div>
          <div className="flex flex-col gap-6">
            <Words title="Let the deal come to you">
              Not ready to book? Set the price you’d pay and we’ll email you when a fare drops below it.
            </Words>
            {example && <EmailCard example={example} />}
            <Link href="/alerts" className="btn btn-primary self-start">Create a price alert</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Words({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="text-2xl md:text-[32px] md:leading-10 font-bold text-navy tracking-tight text-balance">{title}</h2>
      <p className="mt-2 text-base md:text-[17px] md:leading-7 text-slate-700 max-w-[52ch]">{children}</p>
    </div>
  );
}

const CARD = 'rounded-xl bg-white p-4 md:p-6 shadow-[0_8px_28px_rgba(13,26,92,0.10)]';

function HistoryCard({ example }: { example: PriceExample }) {
  const low = Math.min(...example.history.map((p) => p.price));
  const { rating, percent } = dealRating(example.price, low);
  return (
    <figure className={CARD}>
      <figcaption className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <span>
          <span className="block font-semibold text-slate-900">{example.from} to {example.to}</span>
          <span className="block text-sm text-slate-600">{formatTrip(example.departureDate, example.returnDate)}, {example.airline}, {stopsLabel(example.stops)}</span>
        </span>
        <span className="flex items-center gap-2.5">
          <DealBadge rating={rating} percent={percent} />
          <span className="text-2xl font-bold text-navy tabular-nums">{formatPrice(example.price)}</span>
        </span>
      </figcaption>
      <PriceTrend data={example.history} className="h-40 md:h-48" />
      <p className="mt-4 text-[13px] leading-5 text-slate-600">
        Lowest price for these dates on Google Flights, day by day. Checked {formatDay(example.seenAt)}.
      </p>
    </figure>
  );
}

function MonthsCard({ route, months }: MonthPrices) {
  const highest = Math.max(...months.map((m) => m.price));
  const lowest = Math.min(...months.map((m) => m.price));
  return (
    <figure className={`${CARD} flex-1`}>
      <figcaption className="mb-4">
        <span className="block font-semibold text-slate-900">{route.from.name} to {route.to.name}</span>
        <span className="block text-sm text-slate-600">Lowest round trip seen for each month</span>
      </figcaption>
      <ul className="space-y-1.5">
        {months.map((fare) => (
          <li
            key={fare.departureDate}
            title={`${formatTrip(fare.departureDate, fare.returnDate)}, ${fare.airline}, ${stopsLabel(fare.stops)}`}
            className="grid grid-cols-[2.25rem_1fr_3.5rem] items-center gap-3 text-sm"
          >
            <span className="text-slate-600">{formatDay(fare.departureDate, { month: 'short' })}</span>
            <span className={`h-5 rounded-r ${fare.price === lowest ? 'bg-brand' : 'bg-brand-light'}`} style={{ width: `${(fare.price / highest) * 100}%` }} />
            <span className={`text-right tabular-nums ${fare.price === lowest ? 'font-bold text-navy' : 'text-slate-700'}`}>{formatPrice(fare.price)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] leading-5 text-slate-600">
        From Google Flights searches in the last 30 days.{' '}
        <Link href={`/flights/${route.slug}`} className="link">See dates and airlines</Link>
      </p>
    </figure>
  );
}

/** The alert email, cut down. Its colors and wording follow lib/resend/send-alert-email.ts. */
function EmailCard({ example }: { example: PriceExample }) {
  const target = Math.ceil((example.price + 1) / 25) * 25;
  return (
    <figure className="flex-1 overflow-hidden rounded-xl bg-white shadow-[0_8px_28px_rgba(13,26,92,0.10)]">
      <figcaption className="border-b border-slate-200 px-4 md:px-6 py-3 text-[13px] leading-5 text-slate-600">
        Example email, with a real fare from {formatDay(example.seenAt)}
      </figcaption>
      <div className="bg-navy px-4 md:px-6 py-4 text-white">
        <p className="text-[13px] font-semibold text-white/75">Price alert</p>
        <p className="text-xl font-bold">{example.from} → {example.to}</p>
      </div>
      <div className="px-4 md:px-6 py-5">
        <p><span className="text-3xl font-extrabold text-slate-900 tabular-nums">{formatPrice(example.price)}</span> <span className="text-[13px] text-slate-600">per person, round trip</span></p>
        <p className="mt-1.5 text-sm text-slate-600">This is within your {formatPrice(target)} target.</p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-slate-200 pt-4 text-sm">
          <dt className="text-slate-600">Outbound</dt><dd className="font-medium text-slate-900">{formatDay(example.departureDate, { weekday: 'short', month: 'short', day: 'numeric' })}</dd>
          <dt className="text-slate-600">Return</dt><dd className="font-medium text-slate-900">{formatDay(example.returnDate, { weekday: 'short', month: 'short', day: 'numeric' })}</dd>
          <dt className="text-slate-600">Airline</dt><dd className="font-medium text-slate-900">{example.airline}, {stopsLabel(example.stops)}</dd>
        </dl>
      </div>
    </figure>
  );
}
