import Link from 'next/link';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { hasBookingPartner } from '@/lib/booking/booking-link';

const SECTIONS = [
  {
    title: 'Flexible Date Search',
    desc: 'No fixed dates needed. Search by Spring, Summer, Fall, Winter, or Anytime and we scan the full window to surface the cheapest departure dates. Prefer exact dates? Use the custom date range picker.',
  },
  {
    title: 'One-Way & Round-Trip',
    desc: 'Choose one-way or round-trip before you search. Set your trip length with presets (3, 5, 7, 10, 14, 21 days) or enter any custom length. One-way searches hide the return leg and price accordingly.',
  },
  {
    title: 'Hotels',
    desc: 'Choose Hotels to find the cheapest time to stay in any city, town or island, even one without an airport. We check dates across your window on Google Hotels and show the lowest price we find each month, among hotels that guests rate 3.5 or higher. Prices are for the whole stay with two people to a room, and View hotel opens the same hotel, dates and guests on Google Hotels.',
  },
  {
    title: 'Flight + Hotel',
    desc: 'Choose Flight + hotel to find the dates with the lowest total for both, which can differ from the cheapest dates for either one. Check-in is the day your flight lands, so an overnight flight doesn\'t cost you an extra night. If it lands before 5 am, we include the night before. You book the flight and the hotel separately.',
  },
  {
    title: 'Region & Anywhere Search',
    desc: 'Not sure where you want to go? Type "Southeast Asia", "Europe", or "Anywhere" as your destination. We spread searches across the best airports in that region and return one result per destination so you can compare.',
  },
  {
    title: 'Live Streaming Results',
    desc: 'Results populate the moment each flight is found with no waiting for the full search to finish before you can start browsing. The line under the route tells you when more are still on the way.',
  },
  {
    title: 'Interactive Destination Map',
    desc: 'Select Show map on any search to see a color-coded dot for each destination: green for great deals, amber for fair, red for high prices. Click any dot to see the price, airline, dates, and deal rating at a glance.',
  },
  {
    title: 'Filters & Sort',
    desc: 'Narrow results by stops, departure and arrival time window, max price, max duration, and airline. The max duration slider\'s minimum is pinned to the shortest flight in your results so you can\'t accidentally filter everything out. Sort by cheapest, best deal, quickest, soonest or fewest stops.',
  },
  {
    title: '12-Month Price History',
    desc: 'Open Price history on a result to see the past year of prices. You can see whether today\'s price is a seasonal low, a spike, or just average, without having to remember what you paid last time.',
  },
  {
    title: 'Deal Ratings',
    desc: 'We compare each price to its 12-month low, then label it Great deal, Good deal, Fair price or Higher than usual. A fare that matches the lowest price of the year is marked 12-month low. Fares from Aviasales have no rating, because the history comes from Google Flights.',
  },
  hasBookingPartner()
    ? {
        title: 'Book the Flight You Picked',
        desc: 'View deal opens the same flight on the site named under it: Aviasales or Google Flights, whichever our price came from, with no booking fees from us. Aviasales prices can be up to two days old, so the price may have moved when you get there. We may earn a commission if you book on Aviasales, and it never changes the order of your results.',
      }
    : {
        title: 'Book the Flight You Picked',
        desc: 'View deal opens the same flight on the site named under it: Aviasales or Google Flights, whichever our price came from, with no booking fees from us. You compare here and book there.',
      },
  {
    title: 'Price Alerts',
    desc: 'Set a target price for any route and we\'ll email you when fares drop below it, or when one is 30% or more below average. Each alert checks a few of your travel dates every day and works through all of them over about a week, so you don\'t have to check back manually.',
  },
];

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Nav activePage="how-it-works" />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 py-10 md:py-14">
        <h1 className="text-3xl md:text-4xl font-bold text-navy tracking-tight">How FliteSmart works</h1>
        <p className="mt-2 text-lg text-slate-600">What each part of the search does, and how to get the best fare from it.</p>
        <dl className="mt-8 grid md:grid-cols-2 gap-x-12 border-b border-slate-200">
          {SECTIONS.map((s) => (
            <div key={s.title} className="border-t border-slate-200 py-6">
              <dt className="text-lg font-semibold text-slate-900">{s.title}</dt>
              <dd className="mt-1.5 text-[15px] leading-6 text-slate-600">{s.desc}</dd>
            </div>
          ))}
        </dl>
        <Link href="/" className="btn btn-primary mt-8">Search flights</Link>
        <p className="mt-8 text-[13px] leading-5 text-slate-600">
          City and town names come from <a href="https://www.geonames.org" className="link">GeoNames</a>, used under{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" className="link">CC BY 4.0</a>.
        </p>
      </main>
      <Footer />
    </div>
  );
}
