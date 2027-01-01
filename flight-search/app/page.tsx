import Link from 'next/link';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { CommonQuestions } from '@/components/landing/CommonQuestions';
import { HomeSearch } from '@/components/landing/HomeSearch';
import { ProductTour } from '@/components/landing/ProductTour';
import { RouteList } from '@/components/routes/RouteList';
import { getHomeHighlights } from '@/lib/home/highlights';

// Saved fares are refreshed hourly, and by the daily alert run when nobody visits.
export const revalidate = 3600;

export default async function Home() {
  const { routes, monthPrices, example } = await getHomeHighlights();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Nav activePage="flights" />
      <main className="flex-1">
        <HomeSearch />
        <ProductTour example={example} monthPrices={monthPrices} />
        {routes.length > 0 && (
          <section className="max-w-[1200px] mx-auto px-4 md:px-6 py-12 md:py-16">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className="text-2xl font-bold text-navy tracking-tight">Popular routes</h2>
              <Link href="/flights" className="link">See all routes</Link>
            </div>
            <p className="mt-1 mb-5 text-[15px] text-slate-600">Lowest round trips seen in searches over the last 30 days.</p>
            <RouteList routes={routes} />
          </section>
        )}
        <CommonQuestions />
      </main>
      <Footer />
    </div>
  );
}
