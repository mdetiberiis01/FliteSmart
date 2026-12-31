import { FlightResult, ProviderReply } from '../serpapi/flight-search';
import { legTimes, minutesToIsoDuration, parseLocalTime } from '../search/clock';
import { providerFetch } from '../search/provider-fetch';

const TEQUILA_API_KEY = process.env.TEQUILA_API_KEY || '';

const TEQUILA_CABIN: Record<string, string> = { economy: 'M', premium_economy: 'W', business: 'C', first: 'F' };

// Kiwi marks each flight with the direction it belongs to: 0 going out, 1 coming back.
interface RouteSeg { flyTo?: string; airline?: string; local_departure?: string; local_arrival?: string; return?: number }

function toLeg(segs: RouteSeg[], seconds: number) {
  const layovers = segs.slice(0, -1).map((seg) => seg.flyTo ?? '').filter(Boolean);
  return {
    airline: segs[0]?.airline ?? '',
    airlineCode: segs[0]?.airline ?? '',
    stops: Math.max(0, segs.length - 1),
    layovers: layovers.length > 0 ? layovers : undefined,
    duration: minutesToIsoDuration(Math.floor(seconds / 60)),
    ...legTimes(segs[0]?.local_departure, segs[segs.length - 1]?.local_arrival),
  };
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function toTequilaDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export async function searchFlightsTequila(
  origin: string,
  destination: string,
  departureDate: string,
  returnDate?: string,
  cabinClass = 'economy',
  exactDate = false
): Promise<ProviderReply> {
  if (!TEQUILA_API_KEY) return { flights: [], pricePoints: [] };

  try {
    const url = new URL('https://api.tequila.kiwi.com/v2/search');
    url.searchParams.set('fly_from', origin);
    url.searchParams.set('fly_to', destination);
    const lastDeparture = addDays(departureDate, exactDate ? 0 : 2);
    url.searchParams.set('date_from', toTequilaDate(departureDate));
    url.searchParams.set('date_to', toTequilaDate(lastDeparture));
    if (returnDate) {
      const retPlus2 = addDays(returnDate, 2);
      url.searchParams.set('return_from', toTequilaDate(returnDate));
      url.searchParams.set('return_to', toTequilaDate(retPlus2));
    }
    url.searchParams.set('curr', 'USD');
    url.searchParams.set('limit', '5');
    url.searchParams.set('sort', 'price');
    url.searchParams.set('selected_cabins', TEQUILA_CABIN[cabinClass] ?? 'M');

    const response = await providerFetch('tequila', url.toString(), {
      headers: { apikey: TEQUILA_API_KEY },
    });

    const data = await response.json();
    if (!data.data || !Array.isArray(data.data)) return { flights: [], pricePoints: [] };

    const flights: FlightResult[] = (data.data as Record<string, unknown>[])
      .filter((item) => ((item.price as number) ?? 0) > 0)
      .map((item) => {
        const route = (item.route as RouteSeg[] | undefined) ?? [];
        const duration = item.duration as Record<string, number> | undefined;
        const outbound = toLeg(route.filter((seg) => seg.return !== 1), duration?.departure ?? 0);
        const returnSegs = route.filter((seg) => seg.return === 1);
        const airlineCode = outbound.airlineCode || (item.airlines as string[] | undefined)?.[0] || '';

        return {
          ...outbound,
          ...legTimes(item.local_departure as string | undefined, item.local_arrival as string | undefined),
          price: item.price as number,
          airline: airlineCode,
          airlineCode,
          departureDate: parseLocalTime(item.local_departure as string | undefined).date ?? departureDate,
          returnDate: parseLocalTime(returnSegs[0]?.local_departure).date ?? returnDate,
          returnLeg: returnSegs.length > 0 ? toLeg(returnSegs, duration?.return ?? 0) : undefined,
          bookingUrl: item.deep_link as string | undefined,
        };
      })
      .sort((a, b) => (a.price + a.stops * 60) - (b.price + b.stops * 60));

    return { flights, pricePoints: [] };
  } catch (err) {
    console.error('[tequila]', err);
    return { flights: [], pricePoints: [], failed: true };
  }
}
