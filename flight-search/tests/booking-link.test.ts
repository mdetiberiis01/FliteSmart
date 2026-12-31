import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResult } from '@/types/search';
import { NextRequest } from 'next/server';
import { aviasalesSearchUrl } from '@/lib/booking/aviasales-url';
import { getBookingLink } from '@/lib/booking/booking-link';

const NOW = new Date('2027-01-10T12:00:00Z');
const GOOGLE = 'https://www.google.com/travel/flights?tfs=abc';
const flight = { origin: 'JFK', destination: 'LHR', departureDate: '2027-03-12', returnDate: '2027-03-19', bookingUrl: GOOGLE };

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  return () => vi.useRealTimers();
});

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

describe('getBookingLink', () => {
  it('opens Google Flights until a partner is set up', () => {
    expect(getBookingLink(flight)).toEqual({ url: GOOGLE, siteName: 'Google Flights', isPartner: false });
  });

  it('goes through /api/book once a partner is set up', () => {
    turnOnPartner();
    expect(getBookingLink(flight, 'business', 2, 'home')).toEqual({
      url: '/api/book?from=JFK&to=LHR&depart=2027-03-12&return=2027-03-19&cabin=business&adults=2&place=home',
      siteName: 'Aviasales',
      isPartner: true,
    });
  });

  it('keeps Google Flights for a search the partner link cannot express', () => {
    turnOnPartner();
    expect(getBookingLink({ ...flight, departureDate: '2028-03-12', returnDate: undefined }).url).toBe(GOOGLE);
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
  const path = '/api/book?from=JFK&to=LHR&depart=2027-03-12&return=2027-03-19&cabin=economy&adults=1&place=home';

  it('sends the visitor to the link Travelpayouts made, and reuses it', async () => {
    turnOnPartner();
    const { location, go, calls } = await open(path);
    expect(location).toBe(PARTNER_URL);
    expect(JSON.parse(calls.mock.calls[0][1].body as string)).toEqual({
      trs: 789, marker: 123456, shorten: false,
      links: [{ url: 'https://www.aviasales.com/search/JFK1203LHR19031', sub_id: 'home' }],
    });
    expect(await go()).toBe(PARTNER_URL);
    expect(calls).toHaveBeenCalledTimes(1);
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
    expect(location).toMatch(/^https:\/\/www\.google\.com\/flights/);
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
    await sendAlertEmail(alert, { kind: 'price', result });
    return send.mock.calls[0][0].html as string;
  }

  it('links to Google Flights with no commission line by default', async () => {
    const html = await emailHtml();
    expect(html).toContain('View on Google Flights');
    expect(html).not.toContain('commission');
  });

  it('uses a full site link and says we may earn a commission with a partner', async () => {
    turnOnPartner();
    const html = await emailHtml();
    expect(html).toContain('href="https://flitesmart.test/api/book?from=JFK&#38;to=LHR');
    expect(html).toContain('View on Aviasales');
    expect(html).toContain('We may earn a commission');
  });
});
