import { ChevronDown } from 'lucide-react';
import { hasBookingPartner } from '@/lib/booking/booking-link';

const QUESTIONS = [
  {
    q: 'Do I book with FliteSmart?',
    a: 'No. You compare here, and View deal opens the same flight on Google Flights or Aviasales. You book and pay there or with the airline, and they handle changes and refunds.',
  },
  {
    q: 'How do you make money?',
    a: hasBookingPartner()
      ? 'Searching is free and we add no booking fees. We may earn a commission if you book on Aviasales. It never changes the order of your results.'
      : 'Searching is free and we add no booking fees.',
  },
  {
    q: 'How up to date are the prices?',
    a: 'Google prices in your results were checked within the last 12 hours. Aviasales prices were found today or yesterday. Fares can still change before you book, so check the final price on the booking site.',
  },
  {
    q: 'Can I search without choosing a destination?',
    a: 'Yes. Type a region such as Europe, or Anywhere, and compare fares to different cities side by side.',
  },
  {
    q: 'How do price alerts work?',
    a: 'Choose a route and the price you’d pay. We check a few of your travel dates each day and email you when a fare drops below your price. Every email has a link to pause the alert.',
  },
];

export function CommonQuestions() {
  return (
    <section className="border-t border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-12 md:py-16 grid lg:grid-cols-[5fr_7fr] gap-6 lg:gap-14">
        <div>
          <h2 className="text-2xl font-bold text-navy tracking-tight">Common questions</h2>
          <p className="mt-2 text-[15px] text-slate-600">
            Something else? Email <a href="mailto:hello@flitesmart.com" className="link">hello@flitesmart.com</a>.
          </p>
        </div>
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {QUESTIONS.map(({ q, a }) => (
            <details key={q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-slate-900 hover:text-brand [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="pb-5 pr-9 text-[15px] leading-6 text-slate-600">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
