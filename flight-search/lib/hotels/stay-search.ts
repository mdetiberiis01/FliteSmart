import type { SearchParams, SearchResult } from '@/types/search';
import type { Hotel, StayResult } from '@/types/stay';
import { getAirportInfo } from '../geo/airport-lookup';
import { findPlace } from '../geo/places';
import { REGIONS, resolveRegionAirports } from '../geo/region-map';
import {
  finishedInTime, isMockMode, orchestrateSearch, planSearchDates, SearchCoverage, searchTargets,
} from '../search/orchestrator';
import {
  MAX_COMBO_DATES_PER_REGION_DESTINATION, MAX_COMBO_DATES_SINGLE,
  MAX_HOTEL_DATES_PER_REGION_DESTINATION, MAX_HOTEL_DATES_SINGLE,
} from '../search/search-budget';
import { HotelLookup, HotelReply, searchHotels } from '../serpapi/hotel-search';
import { demoHotels } from './demo-hotels';
import { GUESTS_PER_ROOM, MAX_NIGHTS, roomsFor, tripTotal } from './totals';

/** Flights stop at 50 seconds. This leaves the last hotels a moment, before Vercel stops us at 60. */
const COMBO_DEADLINE_MS = 55_000;
const DAY_MS = 86_400_000;

type OnBatch = (results: StayResult[]) => void;

const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
const nightsBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

interface Place {
  code: string; // airport code, or the full name of a place picked for a hotel search
  city: string;
  country: string;
}

/**
 * A city name such as "London" covers several airports, but it has one set of hotels. Only its
 * main airport is used, so that no hotel lookup is paid for twice.
 */
async function stayTargets(destination: string): Promise<{ codes: string[]; isMultiDest: boolean }> {
  const { codes } = await searchTargets(destination);
  const isMultiDest = destination.trim().toLowerCase() === 'anywhere' || Boolean(resolveRegionAirports(destination));
  return { codes: isMultiDest ? codes : codes.slice(0, 1), isMultiDest };
}

/** Landing on a later day but before this hour, a traveler needs the room from the night before. */
const EARLY_ARRIVAL_HOUR = 5;

/** The first night someone needs a hotel. An overnight flight that lands in the morning saves a night. */
function firstNight({ departureDate, arrivalDayOffset = 0, arrivalHour = 12 }: SearchResult): string {
  const early = arrivalDayOffset > 0 && arrivalHour < EARLY_ARRIVAL_HOUR;
  return addDays(departureDate, early ? arrivalDayOffset - 1 : arrivalDayOffset);
}

/** Airports we don't know fall back to the name the visitor picked, such as "Bologna (BLQ)". */
function placeFor(code: string, label?: string): Place {
  const { city, country } = getAirportInfo(code);
  const named = label?.replace(/\s*\([A-Z]{3}\)\s*$/, '').trim();
  return { code, city: city === code && named ? named : city, country };
}

/** A hotel search names a city, town or area. Links from before that name an airport instead. */
async function hotelPlaces(params: SearchParams): Promise<{ places: Place[]; isMultiDest: boolean }> {
  const { destination, destinationLabel } = params;
  // Checked before regions, because "Cape Town, South Africa" has one in its name.
  const isRegion = destination.trim().toLowerCase() in REGIONS;
  const picked = isRegion ? undefined : findPlace(destination);
  if (picked) return { places: [{ code: picked.label, city: picked.name, country: picked.area }], isMultiDest: false };

  const { codes, isMultiDest } = await stayTargets(destination);
  return { places: codes.map((code) => placeFor(code, isMultiDest ? undefined : destinationLabel)), isMultiDest };
}

/** Prices a stay, with a flight if there is one. `failed` means the hotels couldn't be checked. */
async function priceStay(
  place: Place, checkIn: string, checkOut: string, params: SearchParams, flight?: SearchResult
): Promise<{ stay?: StayResult; failed?: boolean }> {
  const travelers = params.travelers ?? 1;
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1) return {};

  const lookup: HotelLookup = {
    city: place.city,
    country: place.country,
    checkIn,
    checkOut,
    nights,
    adults: Math.min(travelers, GUESTS_PER_ROOM),
    minStars: params.hotelStars,
  };
  const reply: HotelReply = isMockMode() ? { hotels: demoHotels(lookup) } : await searchHotels(lookup);
  if (!reply.hotels.length) return { failed: reply.failed };

  return { stay: toStay(place, reply.hotels, { checkIn, checkOut, nights }, travelers, flight) };
}

function toStay(
  place: Place, hotels: Hotel[], dates: Pick<StayResult, 'checkIn' | 'checkOut' | 'nights'>, travelers: number, flight?: SearchResult
): StayResult {
  const rooms = roomsFor(travelers);
  return {
    id: `${flight ? 'combo' : 'hotel'}-${place.code}-${flight?.departureDate ?? dates.checkIn}`,
    destination: place.code,
    destinationCity: place.city,
    destinationCountry: place.country,
    ...dates,
    rooms,
    travelers,
    hotels,
    flight,
    total: tripTotal(hotels[0], rooms, flight?.price, flight ? travelers : 0),
    currency: 'USD',
    dataSource: isMockMode() ? 'demo' : 'serpapi',
  };
}

/** The cheapest stays in a city or region, found by pricing dates spread across the time chosen. */
export async function searchStays(
  params: SearchParams, onBatch: OnBatch, onCoverage: (coverage: SearchCoverage) => void
): Promise<void> {
  const nights = Math.min(params.tripDays ?? 7, MAX_NIGHTS);
  const { places, isMultiDest } = await hotelPlaces(params);
  const dates = isMultiDest
    ? planSearchDates(params, 28, MAX_HOTEL_DATES_PER_REGION_DESTINATION)
    : planSearchDates(params, 7, MAX_HOTEL_DATES_SINGLE);

  let checked = 0;
  let finished = false;
  await finishedInTime(Promise.all(places.flatMap((place) => dates.map(async (checkIn) => {
    const { stay, failed } = await priceStay(place, checkIn, addDays(checkIn, nights), params);
    if (finished) return;
    if (!failed) checked++;
    if (stay) onBatch([stay]);
  }))));
  finished = true;
  onCoverage({ checked, planned: places.length * dates.length });
}

/**
 * The cheapest flight and hotel together. Each date's cheapest flight is priced with the hotels
 * for the nights that flight gives, so the lowest total wins even when neither part is the
 * cheapest on its own.
 */
export async function searchCombos(
  params: SearchParams, onBatch: OnBatch, onCoverage: (coverage: SearchCoverage) => void
): Promise<void> {
  const { codes, isMultiDest } = await stayTargets(params.destination);
  const flightParams: SearchParams = {
    ...params,
    destination: isMultiDest ? params.destination : codes[0] ?? '',
    tripType: 'roundtrip',
  };
  const dates = isMultiDest
    ? planSearchDates(flightParams, 28, MAX_COMBO_DATES_PER_REGION_DESTINATION)
    : planSearchDates(flightParams, 7, MAX_COMBO_DATES_SINGLE);

  // Aviasales fares can leave on any day, so each fare counts towards the closest date we check.
  // That keeps it to one hotel lookup for each date, however many fares there are.
  const closestDate = (day: string) =>
    dates.reduce((a, b) => (Math.abs(nightsBetween(b, day)) < Math.abs(nightsBetween(a, day)) ? b : a));
  const slots = new Map<string, { best: SearchResult; priced: boolean }>();
  const hotelLookups: Promise<void>[] = [];
  let hotelsChecked = 0;
  let finished = false;

  function priceSlot(key: string) {
    const slot = slots.get(key);
    if (!slot || slot.priced || finished) return;
    slot.priced = true;
    const flight = slot.best;
    const place = placeFor(flight.destination, isMultiDest ? undefined : params.destinationLabel);
    const checkIn = firstNight(flight);
    const checkOut = flight.returnDate ?? addDays(flight.departureDate, params.tripDays ?? 7);
    hotelLookups.push(priceStay(place, checkIn, checkOut, params, flight).then(({ stay, failed }) => {
      if (finished) return;
      if (!failed) hotelsChecked++;
      if (stay) onBatch([stay]);
    }));
  }

  let flightCoverage: SearchCoverage = { checked: 0, planned: dates.length * codes.length };
  async function run() {
    await orchestrateSearch(flightParams, (flights) => {
      const ready = new Set<string>();
      for (const flight of flights) {
        const date = closestDate(flight.departureDate);
        const key = `${flight.destination}-${date}`;
        const slot = slots.get(key);
        if (!slot) slots.set(key, { best: flight, priced: false });
        else if (!slot.priced && flight.price < slot.best.price) slot.best = flight;
        // A fare from Google, or an Aviasales fare on the date itself, is the last one for its date.
        if (flight.dataSource !== 'aviasales' || flight.departureDate === date) ready.add(key);
      }
      ready.forEach(priceSlot);
    }, { dates, onCoverage: (coverage) => { flightCoverage = coverage; } });
    // Dates where Google had no flight, but a day close by had an Aviasales fare.
    [...slots.keys()].forEach(priceSlot);
    await Promise.all(hotelLookups);
  }

  if (dates.length && codes.length) await finishedInTime(run(), COMBO_DEADLINE_MS);
  finished = true;
  const unpriced = hotelLookups.length - hotelsChecked;
  onCoverage({ checked: Math.max(0, flightCoverage.checked - unpriced), planned: flightCoverage.planned });
}
