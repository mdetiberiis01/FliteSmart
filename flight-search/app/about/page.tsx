import type { Metadata } from 'next';
import Link from 'next/link';
import { TextPage } from '@/components/legal/TextPage';
import { hasBookingPartner } from '@/lib/booking/booking-link';

export const metadata: Metadata = {
  title: 'About | FliteSmart',
  description: 'Why Mark built FliteSmart: a flight search for people who can travel any time the price is right.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <TextPage title="Built for the flexible traveler">
      <p>Hi, I’m Mark. I built FliteSmart because I love to travel, and I love to do it for cheap.</p>
      <p>
        In school, every trip had to fit around winter break, spring break or summer vacation. Once I graduated from college and
        started a 9-to-5, I realized that was over. I could take time off at any time of year.
      </p>
      <p>
        I don’t mind traveling in the cold, so the question I cared about changed. It wasn’t “what does this cost over the
        holidays?” It was “when is the cheapest time to go?” If that’s winter, I’d love a winter trip. If it’s summer, great. Spring
        and fall, same thing.
      </p>
      <p>
        FliteSmart is for people who think that way. You don’t need to see Berlin over Christmas break. You can go any time, if the
        price is right.
      </p>
      <h2>How it works</h2>
      <p>
        You say where you’d like to go and roughly when, or “Anytime”. FliteSmart checks dates across that window and shows the
        cheapest it finds each month. When you find one you like, you book it on Google Flights or Aviasales.
        {hasBookingPartner() && ' Some Aviasales bookings earn FliteSmart a commission, which never changes the order of your results.'}
      </p>
      <h2>Get in touch</h2>
      <p>Questions, ideas or something broken? Email <a href="mailto:hello@flitesmart.com">hello@flitesmart.com</a>.</p>
      <p className="pt-3"><Link href="/" className="btn btn-primary">Find the cheapest time to go</Link></p>
    </TextPage>
  );
}
