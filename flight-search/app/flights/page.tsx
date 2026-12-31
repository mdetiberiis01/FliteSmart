import type { Metadata } from 'next';
import Link from 'next/link';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { RouteList } from '@/components/routes/RouteList';
import { getCityRoutes } from '@/lib/supabase/route-fares';
import { CityRouteSummary } from '@/lib/routes/summarize';
import { SITE_URL } from '@/lib/site';

// Built on request, so a deploy never publishes an empty list. The data is reloaded hourly.
export const dynamic = 'force-dynamic';

const title = 'Flight routes and recent fares | FliteSmart';
const description = 'Browse flight routes with round-trip economy fares seen in the last 30 days, month by month.';

export async function generateMetadata(): Promise<Metadata> {
  const routes = await getCityRoutes();
  const url = `${SITE_URL}/flights`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website' },
    ...(routes.length === 0 && { robots: { index: false, follow: true } }),
  };
}

export default async function FlightRoutesPage() {
  const byOrigin = new Map<string, CityRouteSummary[]>();
  for (const summary of await getCityRoutes()) {
    const { name, slug } = summary.route.from;
    const key = `${name}|${slug}`;
    byOrigin.set(key, [...(byOrigin.get(key) ?? []), summary]);
  }
  const groups = [...byOrigin.entries()].sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="min-h-screen flex flex-col">
      <Nav activePage="flights" />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 py-8 md:py-12">
        <h1 className="text-3xl md:text-4xl font-bold text-navy tracking-tight">Flight routes</h1>
        {groups.length > 0 ? (
          <>
            <p className="mt-3 text-slate-600 max-w-2xl">
              Lowest round-trip economy fares seen in searches over the last 30 days. Fares change often, so
              search again before you book.
            </p>
            {groups.map(([key, routes]) => (
              <section key={key} className="mt-10">
                <h2 className="text-xl font-semibold text-navy mb-4">From {routes[0].route.from.name}</h2>
                <RouteList routes={routes} />
              </section>
            ))}
          </>
        ) : (
          <div className="mt-3 text-slate-600 max-w-2xl">
            <p>There are no recent fares to show yet. Routes appear here after people search for them.</p>
            <Link href="/" className="btn btn-primary mt-6">Search flights</Link>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
