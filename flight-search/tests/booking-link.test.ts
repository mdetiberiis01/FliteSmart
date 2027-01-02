import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResult } from '@/types/search';
import { NextRequest } from 'next/server';
import { aviasalesSearchUrl } from '@/lib/booking/aviasales-url';
import { getBookingLinks } from '@/lib/booking/booking-link';
import { googleFlightsUrl } from '@/lib/booking/google-flights-url';

const NOW = new Date('2027-01-10T12:00:00Z');
const flight = { origin: 'JFK', destination: 'LHR', departureDate: '2027-03-12', returnDate: '2027-03-19' };

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  return () => vi.useRealTimers();
});

const epoch = (time: string) => Date.parse(`${time}:00Z`) / 1000;
// JFK 19:25 to LHR 11:50 through Keflavik, then back through Lisbon.
const TICKET = `TP${epoch('2027-03-12T19:25')}${epoch('2027-03-13T11:50')}000745JFKKEFLHR`
  + `${epoch('2027-03-19T08:15')}${epoch('2027-03-19T20:05')}000950LHRLISJFK_${'a1'.repeat(16)}_47762`;

function turnOnPartner() {
  vi.stubEnv('BOOKING_PARTNER', 'aviasales');
  vi.stubEnv('AVIASALES_TOKEN', 'token');
  vi.stubEnv('TRAVELPAYOUTS_MARKER', '123456');
  vi.stubEnv('TRAVELPAYOUTS_PROJECT_ID', '789');
}

describe('aviasalesSearchUrl', () => {
  it.each([
    [{ ...flight }, 'JFK1203LHR19031'],
    [{ ...flight, returnDate: undefined }, 'JFK1203LHR1'],
    [{ ...flight, travelers: 2, cabinClass: 'business' }, 'JFK1203LHR1903c2'],
    [{ ...flight, cabinClass: 'premium_economy' }, 'JFK1203LHR1903w1'],
    [{ ...flight, cabinClass: 'first' }, 'JFK1203LHR1903f1'],
  ])('writes day before month, then cabin and travelers (%#)', (search, path) => {
    expect(aviasalesSearchUrl(search)).toBe(`https://www.aviasales.com/search/${path}`);
  });

  it.each([
    ['a city name', { destination: 'Tokyo' }],
    ['a past date', { departureDate: '2027-01-09' }],
    ['a date the link could not tell from this year', { departureDate: '2028-01-09', returnDate: undefined }],
    ['an impossible date', { departureDate: '2027-02-30' }],
    ['a return before departure', { returnDate: '2027-03-01' }],
    ['ten travelers', { travelers: 10 }],
    ['an unknown cabin', { cabinClass: 'constructor' }],
  ])('refuses %s', (_name, change) => {
    expect(aviasalesSearchUrl({ ...flight, ...change })).toBeNull();
  });
});

// Each link below was opened in a browser on 2026-12-31 and showed these Icelandair flights.
describe('googleFlightsUrl', () => {
  const trip = { origin: 'JFK', destination: 'LHR', departureDate: '2027-02-16', returnDate: '2027-02-23' };
  const out = { segments: [
    { from: 'JFK', to: 'KEF', date: '2027-02-16', airline: 'FI', number: '614' },
    { from: 'KEF', to: 'LHR', date: '2027-02-17', airline: 'FI', number: '450' },
  ] };
  const back = { segments: [
    { from: 'LHR', to: 'KEF', date: '2027-02-23', airline: 'FI', number: '451' },
    { from: 'KEF', to: 'JFK', date: '2027-02-23', airline: 'FI', number: '615' },
  ] };
  const SETTINGS = '&hl=en&gl=us&curr=USD';
  const OUT = 'CBwQAhpgEgoyMDI3LTAyLTE2Ih8KA0pGSxIKMjAyNy0wMi0xNhoDS0VGKgJGSTIDNjE0Ih8KA0tFRhIKMjAyNy0wMi0xNxoDTEhSKgJGSTIDNDUwagcIARIDSkZLcgcIARIDTEhS';
  const SEARCH = 'https://www.google.com/travel/flights/search?tfs=CBwQAhoeEgoyMDI3LTAyLTE2agcIARIDSkZLcgcIARIDTEhSGh4SCjIwMjctMDItMjNqBwgBEgNMSFJyBwgBEgNKRktAAUgBcAGCAQsI____________AZgBAQ' + SETTINGS;

  it('chooses the outbound flight and leaves the return open', () => {
    expect(googleFlightsUrl(trip, out)).toBe(
      `https://www.google.com/travel/flights/search?tfs=${OUT}Gh4SCjIwMjctMDItMjNqBwgBEgNMSFJyBwgBEgNKRktAAUgBcAGCAQsI____________AZgBAQ${SETTINGS}`
    );
  });

  it('opens the booking options once both flights are known', () => {
    expect(googleFlightsUrl(trip, out, back)).toBe(
      `https://www.google.com/travel/flights/booking?tfs=${OUT}GmASCjIwMjctMDItMjMiHwoDTEhSEgoyMDI3LTAyLTIzGgNLRUYqAkZJMgM0NTEiHwoDS0VGEgoyMDI3LTAyLTIzGgNKRksqAkZJMgM2MTVqBwgBEgNMSFJyBwgBEgNKRktAAUgBcAGCAQsI____________AZgBAQ${SETTINGS}`
    );
  });

  it('opens the booking options of a one-way flight, for every traveler', () => {
    expect(googleFlightsUrl({ ...trip, returnDate: undefined, travelers: 2 }, out)).toBe(
      `https://www.google.com/travel/flights/booking?tfs=${OUT}QAFAAUgBcAGCAQsI____________AZgBAg${SETTINGS}`
    );
  });

  it('opens the plain search when the flight is unknown or does not fit the trip', () => {
    expect(googleFlightsUrl(trip)).toBe(SEARCH);
    expect(googleFlightsUrl(trip, { segments: out.segments.slice(0, 1) })).toBe(SEARCH);
    expect(googleFlightsUrl(trip, { segments: back.segments })).toBe(SEARCH);
  });
});

describe('getBookingLinks', () => {
  const segments = [{ from: 'JFK', to: 'LHR', date: '2027-03-12', airline: 'BA', number: '178' }];
  const google = { url: googleFlightsUrl(flight, { segments }), siteName: 'Google Flights', isPartner: false };
  const partner = {
    url: '/api/book?from=JFK&to=LHR&depart=2027-03-12&return=2027-03-19&cabin=business&adults=2&place=saved',
    siteName: 'Aviasales',
    isPartner: true,
  };

  it('opens the flight on Google Flights, with nothing to compare until a partner is set up', () => {
    expect(getBookingLinks({ ...flight, segments })).toEqual({ main: google, compare: null });
  });

  it('keeps opening the same flight once a partner is set up, and offers the partner to compare', () => {
    turnOnPartner();
    const links = getBookingLinks({ ...flight, segments }, 'business', 2, 'saved');
    expect(links.main).toMatchObject({ siteName: 'Google Flights', isPartner: false });
    expect(links.compare).toEqual(partner);
  });

  it('opens the same ticket on Aviasales for a price that came from there', () => {
    const priced = { ...flight, aviasalesTicket: TICKET };
    const page = `https://www.aviasales.com/search/JFK1203LHR19032?t=${TICKET}`;
    expect(getBookingLinks(priced, 'economy', 2)).toEqual({ main: { url: page, siteName: 'Aviasales', isPartner: false }, compare: null });
    turnOnPartner();
    const { main, compare } = getBookingLinks(priced, 'economy', 2, 'home');
    expect(main).toMatchObject({ siteName: 'Aviasales', isPartner: true });
    expect(Object.fromEntries(new URL(main.url, 'http://x').searchParams)).toMatchObject({ ticket: TICKET, place: 'home', adults: '2' });
    expect(compare).toBeNull();
  });

  it('ignores a ticket for another trip', () => {
    expect(getBookingLinks({ ...flight, returnDate: '2027-03-20', aviasalesTicket: TICKET }).main.siteName).toBe('Google Flights');
  });

  it('has no partner link for a search the partner cannot express', () => {
    turnOnPartner();
    expect(getBookingLinks({ ...flight, departureDate: '2028-03-12', returnDate: undefined }).compare).toBeNull();
  });
});

describe('GET /api/book', () => {
  const PARTNER_URL = 'https://partner.example/abc';
  const success = { result: { links: [{ code: 'success', partner_url: PARTNER_URL }] } };

  async function open(path: string, response: () => Response | Promise<Response> = () => Response.json(success)) {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const calls = vi.fn(async (_url: string, _init: RequestInit) => response());
    vi.stubGlobal('fetch', calls);
    const { GET } = await import('@/app/api/book/route');
    const go = async () => (await GET(new NextRequest(`https://flitesmart.test${path}`))).headers.get('location');
    return { location: await go(), go, calls };
  }
  const path = '/api/book?from=JFK&to=LHR&depart=2027-03-12&return=2027-03-19&cabin=economy&adults=1&place=saved';

  it('sends the visitor to the link Travelpayouts made, and reuses it', async () => {
    turnOnPartner();
    const { location, go, calls } = await open(path);
    expect(location).toBe(PARTNER_URL);
    expect(JSON.parse(calls.mock.calls[0][1].body as string)).toEqual({
      trs: 789, marker: 123456, shorten: false,
      links: [{ url: 'https://www.aviasales.com/search/JFK1203LHR19031', sub_id: 'saved' }],
    });
    expect(await go()).toBe(PARTNER_URL);
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it('opens a ticket that matches the trip, and drops anything else', async () => {
    turnOnPartner();
    const page = 'https://www.aviasales.com/search/JFK1203LHR19031';
    const down = () => Promise.reject(new Error('timeout'));
    expect((await open(`${path}&ticket=${TICKET}`, down)).location).toBe(`${page}?t=${TICKET}`);
    for (const bad of [TICKET.replaceAll('JFK', 'EWR'), `${TICKET}%26x=1`, 'https://evil.example', '%0d%0aX: 1']) {
      expect((await open(`${path}&ticket=${bad}`, down)).location).toBe(page);
    }
    expect((await open(`${path.replace('economy', 'business')}&ticket=${TICKET}`, down)).location).not.toContain('t=');
  });

  it.each([
    ['refuses the link', () => Response.json({ result: { links: [{ code: 'failed', message: 'trs is not subscribed for brand' }] } })],
    ['rejects the token', () => new Response('no', { status: 401 })],
    ['is down', () => Promise.reject(new Error('timeout'))],
  ])('still opens the flight when Travelpayouts %s', async (_name, response) => {
    turnOnPartner();
    const { location } = await open(path, response);
    expect(location).toBe('https://www.aviasales.com/search/JFK1203LHR19031');
  });

  it('opens Google Flights without calling Travelpayouts when no partner is set up', async () => {
    const { location, calls } = await open(path);
    expect(location).toMatch(/^https:\/\/www\.google\.com\/travel\/flights/);
    expect(calls).not.toHaveBeenCalled();
  });

  it('sends anything it does not recognise to the homepage', async () => {
    turnOnPartner();
    const { location, calls } = await open('/api/book?from=https://evil.example&to=LHR&depart=2027-03-12');
    expect(location).toBe('https://flitesmart.test/');
    expect(calls).not.toHaveBeenCalled();
  });
});

describe('price alert email', () => {
  async function emailHtml() {
    const send = vi.fn().mockResolvedValue({ error: null });
    vi.doMock('resend', () => ({ Resend: class { emails = { send }; } }));
    vi.stubEnv('RESEND_API_KEY', 'key');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://flitesmart.test');
    const { sendAlertEmail } = await import('@/lib/resend/send-alert-email');
    const result: SearchResult = {
      ...flight, id: '1', destinationName: 'London', destinationCity: 'London', destinationCountry: 'United Kingdom',
      price: 400, currency: 'USD', airline: 'BA', airlineCode: 'BA', stops: 0, duration: 'PT7H',
      historicalLow: null, avg12m: null, dealRating: 'good', dealPercent: null, priceHistory: [], dataSource: 'serpapi',
    };
    const alert = { id: 'alert-1', email: 'a@example.com', origin: 'JFK', origin_name: 'New York', destination: 'LHR', max_price: 450 };
    await sendAlertEmail(alert, alert.email, { kind: 'price', result });
    return send.mock.calls[0][0].html as string;
  }

  it('links to Google Flights with no commission line by default', async () => {
    const html = await emailHtml();
    expect(html).toContain('View on Google Flights');
    expect(html).not.toContain('commission');
  });

  it('adds a full link to compare, and says we may earn a commission, with a partner', async () => {
    turnOnPartner();
    const html = await emailHtml();
    expect(html).toContain('href="https://flitesmart.test/api/book?from=JFK&#38;to=LHR');
    expect(html).toContain('View on Google Flights');
    expect(html).toContain('Compare on Aviasales');
    expect(html).toContain('We may earn a commission');
  });
});
