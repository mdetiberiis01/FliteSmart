import type { Metadata } from 'next';
import Link from 'next/link';
import { TextPage } from '@/components/legal/TextPage';

export const metadata: Metadata = {
  title: 'Terms | FliteSmart',
  description: 'The terms for using FliteSmart to compare flight and hotel prices.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <TextPage title="Terms of use" updated="January 1, 2027">
      <p>By using FliteSmart, you agree to these terms.</p>

      <h2>What FliteSmart does</h2>
      <p>FliteSmart compares flight and hotel prices and links you to other sites to book. We don’t sell tickets or rooms, take payments, or act as your travel agent. Your booking is with the airline, hotel or site you book with. Their terms apply, and they handle payments, changes, cancellations and refunds.</p>

      <h2>Prices</h2>
      <p>Prices come from Google Flights, Google Hotels and Aviasales. They can be out of date or wrong, and can change before you book. Check the price, dates, baggage and other rules on the booking site before you pay. Deal ratings, price history and “typical” prices are guides based on past prices. They don’t predict what a fare will do next.</p>

      <h2>Price alerts</h2>
      <p>We check a few of an alert’s dates at a time, so an alert can miss a fare or arrive after it has gone. Don’t rely on one for a trip you have to take.</p>

      <h2>Commission</h2>
      <p>We may earn a commission when you book through some links to Aviasales. It doesn’t change the order of your results.</p>

      <h2>Your account</h2>
      <p>Use an email address that belongs to you, and keep your password private. You can ask us to close your account at any time.</p>

      <h2>Fair use</h2>
      <p>Don’t use automated tools to search or copy the site, try to get around its search limits, interfere with it, or break the law with it. We may limit or close accounts that do.</p>

      <h2>No guarantees</h2>
      <p>FliteSmart is free and provided as it is. We can’t promise that it will always be available or free of mistakes. As far as the law allows, we aren’t responsible for losses that come from using it, including from a wrong price, a missed alert, or a booking made on another site. Nothing here limits rights that the law doesn’t let us limit.</p>

      <h2>Changes and contact</h2>
      <p>We may update these terms, and we’ll change the date at the top when we do. Our <Link href="/privacy">privacy page</Link> explains what we do with your information. Questions? Email <a href="mailto:hello@flitesmart.com">hello@flitesmart.com</a>.</p>
    </TextPage>
  );
}
