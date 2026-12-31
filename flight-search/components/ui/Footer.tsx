import Link from 'next/link';
import { Logo } from './Logo';
import { hasBookingPartner } from '@/lib/booking/booking-link';

const LINKS = [
  { label: 'Search flights', href: '/' },
  { label: 'Flight routes', href: '/flights' },
  { label: 'Price alerts', href: '/alerts' },
  { label: 'How it works', href: '/how-it-works' },
  { label: 'Sign in', href: '/login' },
];

export function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <Logo />
          <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-slate-700">
            {LINKS.map((l) => (
              <li key={l.href}><Link href={l.href} className="hover:text-brand hover:underline">{l.label}</Link></li>
            ))}
            <li><a href="mailto:hello@flitesmart.com" className="hover:text-brand hover:underline">Contact</a></li>
          </ul>
        </div>
        <p className="mt-6 text-[13px] leading-relaxed text-slate-500 max-w-3xl">
          FliteSmart compares fares and links you to {hasBookingPartner() ? 'Google Flights or Aviasales' : 'Google Flights'} to book.{hasBookingPartner() && ' We may earn a commission if you book on Aviasales.'} Prices can change before you book, and FliteSmart is not affiliated with any airline. © {new Date().getFullYear()} FliteSmart
        </p>
      </div>
    </footer>
  );
}
