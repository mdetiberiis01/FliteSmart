import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { MonthSearchButton } from '@/components/routes/MonthSearchButton';
import { RouteList } from '@/components/routes/RouteList';
import { RouteSearch } from '@/components/routes/RouteSearch';
import { getCityRoutes, getRouteFares } from '@/lib/supabase/route-fares';
import { City, distanceMiles, parseRouteSlug } from '@/lib/routes/cities';
import { cheapest, cheapestByMonth, MIN_FARES_TO_INDEX } from '@/lib/routes/summarize';
import { formatPrice } from '@/lib/utils/format-price';
import { SITE_URL } from '@/lib/site';

// Each page is built on its first visit from saved fares, then rebuilt at most once an hour.
// Nothing here may call a flight provider: crawlers visit these pages, and searches cost money.
export const revalidate = 3600;
export function generateStaticParams() {
  return [];
}

interface Props {
  params: Promise<{ route: string }>;
}

const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
const shortDate = (date: string) => formatDate(date, { month: 'short', day: 'numeric' });
const monthName = (date: string) => formatDate(date, { month: 'long', year: 'numeric' });
const stopsLabel = (stops: number) => (stops === 0 ? 'Nonstop' : `${stops} stop${stops === 1 ? '' : 's'}`);
const tripDays = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000);
const airportList = (city: City) => city.airports.join(', ');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const route = parseRouteSlug((await params).route);
  if (!route) return {};
  const fares = await getRouteFares(route);
  const title = `Flights from ${route.from.name} to ${route.to.name} | FliteSmart`;
  const description = `Compare recent round-trip fares from ${route.from.name} to ${route.to.name} by month, with airlines and stops, then search live prices.`;
  const url = `${SITE_URL}/flights/${route.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website' },
    ...(fares.length < MIN_FARES_TO_INDEX && { robots: { index: false, follow: true } }),
  };
}

export default async function RoutePage({ params }: Props) {
  const route = parseRouteSlug((await params).route);
  if (!route) notFound();

  const [fares, allRoutes] = await Promise.all([getRouteFares(route), getCityRoutes()]);
  const { from, to } = route;
  const lowest = cheapest(fares);
  const nonstop = cheapest(fares.filter((fare) => fare.stops === 0));
  const airlines = [...new Set(fares.map((fare) => fare.airline))].sort();
  const miles = distanceMiles(route);
  const related = allRoutes
    .filter((other) => other.route.slug !== route.slug)
    .filter(({ route: other }) => other.from.slug === from.slug || other.to.slug === to.slug)
    .slice(0, 9);

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Flight routes', item: `${SITE_URL}/flights` },
      { '@type': 'ListItem', position: 2, name: `${from.name} to ${to.name}`, item: `${SITE_URL}/flights/${route.slug}` },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs).replace(/</g, '\\u003c') }}
      />
      <Nav activePage="flights" />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 py-8 md:py-12">
        <nav aria-label="Breadcrumb" className="text-sm text-slate-600 mb-3">
          <Link href="/flights" className="link">Flight routes</Link>
          <span aria-hidden="true" className="mx-2">/</span>
          <span aria-current="page">{from.name} to {to.name}</span>
        </nav>
        <h1 className="text-3xl md:text-4xl font-bold text-navy tracking-tight">
          Flights from {from.name} to {to.name}
        </h1>
        <p className="mt-3 text-slate-600 max-w-2xl">
          {lowest
            ? `The lowest recent round-trip fare is ${formatPrice(lowest.price)} with ${lowest.airline}, leaving ${shortDate(lowest.departureDate)}. It was seen on ${shortDate(lowest.observedAt)}.`
            : 'We have no recent fares for this route. Search below to see live prices.'}
        </p>

        <div className="mt-6">
          <RouteSearch
            origin={lowest?.origin ?? from.airports[0]}
            originName={from.name}
            destination={lowest?.destination ?? to.airports[0]}
            destinationLabel={to.name}
          />
        </div>

        {fares.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-navy">Lowest recent fare by month</h2>
            <p className="mt-1 mb-4 text-sm text-slate-600">
              Round trip in economy for one adult, seen on Google Flights in the last 30 days. Fares change often.
            </p>
            <ul className="panel divide-y divide-slate-200">
              {cheapestByMonth(fares).map((fare) => (
                <li key={fare.departureDate} className="px-4 py-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <div className="flex-1 min-w-[200px]">
                    <h3 className="font-semibold text-navy">{monthName(fare.departureDate)}</h3>
                    <p className="text-sm text-slate-600">
                      {shortDate(fare.departureDate)} to {shortDate(fare.returnDate)}, {fare.origin} to {fare.destination}
                    </p>
                    <p className="text-sm text-slate-600">{fare.airline}, {stopsLabel(fare.stops).toLowerCase()}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold text-navy">{formatPrice(fare.price)}</p>
                    <p className="text-xs text-slate-500">Seen {shortDate(fare.observedAt)}</p>
                  </div>
                  <MonthSearchButton
                    origin={fare.origin}
                    originName={from.name}
                    destination={fare.destination}
                    destinationLabel={to.name}
                    departureDate={fare.departureDate}
                    tripDays={tripDays(fare.departureDate, fare.returnDate)}
                    label={`Search ${formatDate(fare.departureDate, { month: 'long' })}`}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-navy mb-4">About this route</h2>
          <dl className="panel px-4 py-4 grid sm:grid-cols-2 gap-4 text-sm">
            <Fact label={`${from.name} airports`}>{airportList(from)}</Fact>
            <Fact label={`${to.name} airports`}>{airportList(to)}</Fact>
            {miles !== null && <Fact label="Straight-line distance">{miles.toLocaleString('en-US')} miles</Fact>}
            {airlines.length > 0 && <Fact label="Airlines in recent fares">{airlines.join(', ')}</Fact>}
            {nonstop && <Fact label="Lowest recent nonstop fare">{formatPrice(nonstop.price)} with {nonstop.airline}</Fact>}
          </dl>
        </section>

        {related.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-navy mb-4">Related routes</h2>
            <RouteList routes={related} />
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-medium text-navy">{children}</dd>
    </div>
  );
}
