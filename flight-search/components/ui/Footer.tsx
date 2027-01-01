import Link from 'next/link';
import { Logo } from './Logo';
import { hasBookingPartner } from '@/lib/booking/booking-link';

const COLUMNS = [
  {
    title: 'Explore',
    links: [
      { label: 'Search flights and hotels', href: '/' },
      { label: 'Flight routes', href: '/flights' },
      { label: 'How it works', href: '/how-it-works' },
    ],
  },
  {
    title: 'Your trips',
    links: [
      { label: 'Price alerts', href: '/alerts' },
      { label: 'Saved flights', href: '/account/saved' },
      { label: 'Sign in', href: '/login' },
    ],
  },
  {
    title: 'FliteSmart',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Contact', href: 'mailto:hello@flitesmart.com' },
      { label: 'Privacy', href: '/privacy' },
      { label: 'Terms', href: '/terms' },
    ],
  },
];

export function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 pt-10 md:pt-12 pb-8">
        <div className="grid grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr] gap-x-6 gap-y-8">
          <div className="col-span-2 lg:col-span-1">
            <Logo />
            <p className="mt-3 text-[15px] leading-6 text-slate-600 max-w-[34ch]">Cheap flights and hotels for people who can travel any time.</p>
          </div>
          {COLUMNS.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2 className="text-sm font-semibold text-navy">{title}</h2>
              <ul className="mt-3 space-y-2.5 text-[15px] text-slate-700">
                {links.map((l) => (
                  <li key={l.href}><Link href={l.href} className="hover:text-brand hover:underline">{l.label}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-10 border-t border-slate-200 pt-6 text-[13px] leading-5 text-slate-600">
          <p className="max-w-3xl">
            FliteSmart compares flight and hotel prices and links you to Google or Aviasales to book.{hasBookingPartner() && ' We may earn a commission if you book on Aviasales.'} Prices can change before you book, and FliteSmart is not affiliated with any airline.
          </p>
          <p className="mt-2">© {new Date().getFullYear()} FliteSmart</p>
        </div>
      </div>
    </footer>
  );
}
