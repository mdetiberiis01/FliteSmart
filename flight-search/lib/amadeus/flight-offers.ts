import { amadeusGet, isAmadeusConfigured } from './client';
import { AmadeusFlightOffer } from '@/types/amadeus';

interface FlightOffersResponse {
  data: AmadeusFlightOffer[];
}

/** Returns no offers when Amadeus is not set up; throws when it can't answer. */
export async function getFlightOffers(
  origin: string,
  destination: string,
  departureDate: string,
  returnDate?: string,
  adults = 1,
  cabinClass = 'economy'
): Promise<AmadeusFlightOffer[]> {
  if (!isAmadeusConfigured()) return [];

  const params: Record<string, string> = {
    originLocationCode: origin,
    destinationLocationCode: destination,
    departureDate,
    adults: adults.toString(),
    travelClass: cabinClass.toUpperCase(),
    max: '5',
    currencyCode: 'USD',
  };
  if (returnDate) params.returnDate = returnDate;

  const data = await amadeusGet<FlightOffersResponse>('/v2/shopping/flight-offers', params);
  return data.data || [];
}
