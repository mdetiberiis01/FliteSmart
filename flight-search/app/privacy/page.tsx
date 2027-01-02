import type { Metadata } from 'next';
import { TextPage } from '@/components/legal/TextPage';

export const metadata: Metadata = {
  title: 'Privacy | FliteSmart',
  description: 'What FliteSmart collects, why, who it is shared with, and how to have it deleted.',
  alternates: { canonical: '/privacy' },
};

// Keep this true to the code. Update it when the site starts to collect or share something new.
export default function PrivacyPage() {
  return (
    <TextPage title="Privacy" updated="January 2, 2027">
      <p>You can search FliteSmart without an account. This page says what we collect, why, and who else handles it. We don’t sell your information or show ads.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your name, email address and password, and your home airport if you add one. The password is stored in scrambled form, and we can’t read it.</li>
        <li><strong>Price alerts:</strong> the route, dates, trip length and target price, plus when we last checked and emailed you.</li>
        <li><strong>Saved flights:</strong> the details of each flight you save.</li>
        <li><strong>Search limits:</strong> each search costs us money, so we count them. We store a code made from your internet address, and from your account or a random visitor number. We don’t store the address itself. These records are deleted after about two months.</li>
        <li><strong>Sign-up limits:</strong> to stop people from sending sign-up emails to strangers, we count them. We store codes made from the email address and the internet address, and delete them after about two days.</li>
        <li><strong>Page views:</strong> we count visits with Vercel Web Analytics, which uses no cookies. We remove everything after the page’s address, so it doesn’t receive your searches.</li>
      </ul>
      <p>We also keep the fares that searches find, such as “New York to London, March 2, $587”. They aren’t linked to the person who searched, and they appear on our public route pages.</p>

      <h2>Your location</h2>
      <p>We use the rough location of your internet connection to suggest fares from a big airport near you. Your browser shares a more exact location only if you tap the location icon and agree. We use either one to find an airport and don’t save it.</p>

      <h2>Cookies and browser storage</h2>
      <ul>
        <li>A cookie named <code>fs_visitor</code> holds a random number for up to 180 days, so that we can count searches fairly.</li>
        <li>If you sign in, your browser stores what keeps you signed in. It can also briefly store a flight you’re saving while you sign in.</li>
      </ul>
      <p>Aviasales, Google and other sites you open from here use their own cookies under their own policies.</p>

      <h2>Who else handles it</h2>
      <ul>
        <li><strong>Supabase</strong> stores accounts, alerts and saved flights.</li>
        <li><strong>Vercel</strong> hosts the site, and keeps short-term technical logs that can include internet addresses.</li>
        <li><strong>Resend</strong> sends our emails, so it receives your email address and the email’s contents.</li>
        <li><strong>SerpApi and Travelpayouts</strong> look up prices. They receive the places and dates of a search, not who made it.</li>
        <li><strong>Travelpayouts and Aviasales</strong> are told which page of ours a booking link was on, so that we can be paid a commission.</li>
        <li><strong>Unsplash, Google and CARTO</strong> supply photos, airline logos and maps. Your browser loads these directly, so those companies see your internet address.</li>
      </ul>
      <p>We may also share information if the law requires it.</p>

      <h2>Your choices</h2>
      <ul>
        <li>Pause an alert from any alert email, or manage all of them in your account.</li>
        <li>Remove saved flights in your account.</li>
        <li>To see, correct or delete your information, or close your account, email <a href="mailto:hello@flitesmart.com">hello@flitesmart.com</a> from the address you signed up with.</li>
      </ul>
      <p>We keep your account, alerts and saved flights until you delete them or ask us to.</p>

      <h2>Changes</h2>
      <p>If we change what we collect or share, we’ll update this page and the date at the top.</p>
    </TextPage>
  );
}
