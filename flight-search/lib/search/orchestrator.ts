import fs from 'fs';
import path from 'path';
import { SearchParams, SearchResult, PricePoint } from '@/types/search';
import { resolveDestination } from '../geo/resolve-destination';
import { resolveRegionAirports } from '../geo/region-map';
import { getAirportInfo } from '../geo/airport-lookup';
import { daysFromToday, getDateRanges, generateSearchDates, getSearchWindow, isExactDate, DateRange } from './date-ranges';
import { mergeAndDeduplicateResults } from './result-merger';
import {
  ALERT_DATES_PER_DAY_REGION,
  ALERT_DATES_PER_DAY_SINGLE,
  BOOKABLE_DAYS,
  MAX_DATES_DOMESTIC,
  MAX_DATES_PER_REGION_DESTINATION,
  MAX_DATES_SINGLE,
  SEARCH_REUSE_SECONDS,
  rotateDates,
  spreadDates,
} from './search-budget';
import { FlightResult, ProviderReply, searchFlights } from '../serpapi/flight-search';
import { searchFlightsTequila } from '../tequila/flight-search';
import { getFlightOffers } from '../amadeus/flight-offers';
import { AmadeusFlightOffer, AmadeusItinerary } from '@/types/amadeus';
import { legTimes, parseLocalTime } from './clock';
import { findAviasalesFares } from '../aviasales/flight-search';
import { savePriceSnapshots, updatePriceSummary } from '../supabase/price-cache';
import { FoundFare, saveRouteFares } from '../supabase/route-fares';
import { dealRating } from '../utils/deal-rating';

const MOCK_FLAG = path.join(process.cwd(), '.mock-mode');
export function isMockMode(): boolean {
  return fs.existsSync(MOCK_FLAG);
}

// ---------------------------------------------------------------------------
// Demo data — shown when SerpAPI key is not configured or returns no results
// ---------------------------------------------------------------------------

// prettier-ignore
const DEMO_DESTINATIONS = [
  // Europe
  { iataCode: 'LHR', city: 'London',        country: 'United Kingdom', basePrice: 420,  airline: 'British Airways',   airlineCode: 'BA', stops: 0, duration: 'PT7H' },
  { iataCode: 'CDG', city: 'Paris',          country: 'France',         basePrice: 390,  airline: 'Air France',        airlineCode: 'AF', stops: 0, duration: 'PT7H30M' },
  { iataCode: 'FCO', city: 'Rome',           country: 'Italy',          basePrice: 450,  airline: 'Lufthansa',         airlineCode: 'LH', stops: 1, duration: 'PT10H' },
  { iataCode: 'AMS', city: 'Amsterdam',      country: 'Netherlands',    basePrice: 410,  airline: 'KLM',               airlineCode: 'KL', stops: 0, duration: 'PT7H45M' },
  // East Asia
  { iataCode: 'NRT', city: 'Tokyo',          country: 'Japan',          basePrice: 780,  airline: 'Japan Airlines',    airlineCode: 'JL', stops: 0, duration: 'PT14H' },
  { iataCode: 'ICN', city: 'Seoul',          country: 'South Korea',    basePrice: 820,  airline: 'Korean Air',        airlineCode: 'KE', stops: 0, duration: 'PT14H30M' },
  // Southeast Asia
  { iataCode: 'BKK', city: 'Bangkok',        country: 'Thailand',       basePrice: 650,  airline: 'Thai Airways',      airlineCode: 'TG', stops: 1, duration: 'PT18H' },
  { iataCode: 'SIN', city: 'Singapore',      country: 'Singapore',      basePrice: 720,  airline: 'Singapore Airlines',airlineCode: 'SQ', stops: 0, duration: 'PT18H30M' },
  // Middle East
  { iataCode: 'DXB', city: 'Dubai',          country: 'UAE',            basePrice: 560,  airline: 'Emirates',          airlineCode: 'EK', stops: 0, duration: 'PT12H' },
  // Latin America
  { iataCode: 'MEX', city: 'Mexico City',    country: 'Mexico',         basePrice: 280,  airline: 'American Airlines', airlineCode: 'AA', stops: 0, duration: 'PT5H30M' },
  { iataCode: 'GRU', city: 'São Paulo',      country: 'Brazil',         basePrice: 510,  airline: 'LATAM Airlines',    airlineCode: 'LA', stops: 1, duration: 'PT10H' },
  // Oceania
  { iataCode: 'SYD', city: 'Sydney',         country: 'Australia',      basePrice: 1100, airline: 'Qantas',            airlineCode: 'QF', stops: 1, duration: 'PT21H' },

  // United States domestic
  { iataCode: 'ORD', city: 'Chicago',       country: 'United States',  basePrice: 180, airline: 'United Airlines',    airlineCode: 'UA', stops: 0, duration: 'PT2H30M' },
  { iataCode: 'LAX', city: 'Los Angeles',   country: 'United States',  basePrice: 220, airline: 'Delta Air Lines',    airlineCode: 'DL', stops: 0, duration: 'PT5H30M' },
  { iataCode: 'MIA', city: 'Miami',         country: 'United States',  basePrice: 160, airline: 'American Airlines', airlineCode: 'AA', stops: 0, duration: 'PT3H' },
  { iataCode: 'ATL', city: 'Atlanta',       country: 'United States',  basePrice: 150, airline: 'Delta Air Lines',    airlineCode: 'DL', stops: 0, duration: 'PT2H15M' },
  { iataCode: 'DFW', city: 'Dallas',        country: 'United States',  basePrice: 190, airline: 'American Airlines', airlineCode: 'AA', stops: 0, duration: 'PT3H30M' },
  { iataCode: 'DEN', city: 'Denver',        country: 'United States',  basePrice: 200, airline: 'United Airlines',    airlineCode: 'UA', stops: 0, duration: 'PT4H' },
  { iataCode: 'SEA', city: 'Seattle',       country: 'United States',  basePrice: 260, airline: 'Alaska Airlines',   airlineCode: 'AS', stops: 0, duration: 'PT6H' },
  { iataCode: 'BOS', city: 'Boston',        country: 'United States',  basePrice: 130, airline: 'JetBlue',           airlineCode: 'B6', stops: 0, duration: 'PT1H15M' },
  { iataCode: 'LAS', city: 'Las Vegas',     country: 'United States',  basePrice: 240, airline: 'Southwest',         airlineCode: 'WN', stops: 0, duration: 'PT5H' },
  { iataCode: 'SFO', city: 'San Francisco', country: 'United States',  basePrice: 240, airline: 'United Airlines',    airlineCode: 'UA', stops: 0, duration: 'PT6H' },
  { iataCode: 'PHX', city: 'Phoenix',       country: 'United States',  basePrice: 210, airline: 'Southwest',         airlineCode: 'WN', stops: 0, duration: 'PT4H30M' },
  { iataCode: 'MSP', city: 'Minneapolis',   country: 'United States',  basePrice: 175, airline: 'Delta Air Lines',    airlineCode: 'DL', stops: 0, duration: 'PT2H45M' },
  { iataCode: 'DTW', city: 'Detroit',       country: 'United States',  basePrice: 155, airline: 'Delta Air Lines',    airlineCode: 'DL', stops: 0, duration: 'PT1H45M' },
  { iataCode: 'IAD', city: 'Washington',    country: 'United States',  basePrice: 140, airline: 'United Airlines',    airlineCode: 'UA', stops: 0, duration: 'PT1H30M' },
  { iataCode: 'HNL', city: 'Honolulu',      country: 'United States',  basePrice: 380, airline: 'Hawaiian Airlines', airlineCode: 'HA', stops: 0, duration: 'PT10H' },
  // Western Europe (extended)
  { iataCode: 'MAD', city: 'Madrid',         country: 'Spain',          basePrice: 400,  airline: 'Iberia',            airlineCode: 'IB', stops: 0, duration: 'PT8H' },
  { iataCode: 'BCN', city: 'Barcelona',      country: 'Spain',          basePrice: 415,  airline: 'Iberia',            airlineCode: 'IB', stops: 0, duration: 'PT8H15M' },
  { iataCode: 'FRA', city: 'Frankfurt',      country: 'Germany',        basePrice: 430,  airline: 'Lufthansa',         airlineCode: 'LH', stops: 0, duration: 'PT8H30M' },
  { iataCode: 'LIS', city: 'Lisbon',         country: 'Portugal',       basePrice: 395,  airline: 'TAP Air Portugal',  airlineCode: 'TP', stops: 0, duration: 'PT7H45M' },
  { iataCode: 'ATH', city: 'Athens',         country: 'Greece',         basePrice: 460,  airline: 'Aegean Airlines',   airlineCode: 'A3', stops: 1, duration: 'PT11H' },
  { iataCode: 'VIE', city: 'Vienna',         country: 'Austria',        basePrice: 445,  airline: 'Austrian Airlines', airlineCode: 'OS', stops: 1, duration: 'PT10H30M' },
  { iataCode: 'MUC', city: 'Munich',         country: 'Germany',        basePrice: 435,  airline: 'Lufthansa',         airlineCode: 'LH', stops: 0, duration: 'PT8H45M' },
  { iataCode: 'ZRH', city: 'Zurich',         country: 'Switzerland',    basePrice: 480,  airline: 'Swiss',             airlineCode: 'LX', stops: 0, duration: 'PT9H' },
  { iataCode: 'DUB', city: 'Dublin',         country: 'Ireland',        basePrice: 405,  airline: 'Aer Lingus',        airlineCode: 'EI', stops: 0, duration: 'PT6H30M' },
  { iataCode: 'BRU', city: 'Brussels',       country: 'Belgium',        basePrice: 420,  airline: 'Brussels Airlines', airlineCode: 'SN', stops: 0, duration: 'PT7H30M' },
  { iataCode: 'NAP', city: 'Naples',         country: 'Italy',          basePrice: 460,  airline: 'Lufthansa',         airlineCode: 'LH', stops: 1, duration: 'PT10H30M' },
  { iataCode: 'OPO', city: 'Porto',          country: 'Portugal',       basePrice: 400,  airline: 'TAP Air Portugal',  airlineCode: 'TP', stops: 0, duration: 'PT7H30M' },
  // Scandinavia
  { iataCode: 'ARN', city: 'Stockholm',      country: 'Sweden',         basePrice: 470,  airline: 'SAS',               airlineCode: 'SK', stops: 1, duration: 'PT10H' },
  { iataCode: 'CPH', city: 'Copenhagen',     country: 'Denmark',        basePrice: 455,  airline: 'SAS',               airlineCode: 'SK', stops: 1, duration: 'PT9H45M' },
  { iataCode: 'OSL', city: 'Oslo',           country: 'Norway',         basePrice: 465,  airline: 'SAS',               airlineCode: 'SK', stops: 1, duration: 'PT10H15M' },
  { iataCode: 'HEL', city: 'Helsinki',       country: 'Finland',        basePrice: 475,  airline: 'Finnair',           airlineCode: 'AY', stops: 1, duration: 'PT10H30M' },
  // Eastern Europe
  { iataCode: 'WAW', city: 'Warsaw',         country: 'Poland',         basePrice: 430,  airline: 'LOT Polish Airlines',airlineCode: 'LO', stops: 1, duration: 'PT10H' },
  { iataCode: 'PRG', city: 'Prague',         country: 'Czech Republic', basePrice: 440,  airline: 'Czech Airlines',    airlineCode: 'OK', stops: 1, duration: 'PT10H30M' },
  { iataCode: 'BUD', city: 'Budapest',       country: 'Hungary',        basePrice: 445,  airline: 'Wizz Air',          airlineCode: 'W6', stops: 1, duration: 'PT10H45M' },
  { iataCode: 'BEG', city: 'Belgrade',       country: 'Serbia',         basePrice: 450,  airline: 'Air Serbia',        airlineCode: 'JU', stops: 1, duration: 'PT11H' },
  // East Asia (extended)
  { iataCode: 'KIX', city: 'Osaka',          country: 'Japan',          basePrice: 760,  airline: 'Japan Airlines',    airlineCode: 'JL', stops: 0, duration: 'PT14H30M' },
  { iataCode: 'HKG', city: 'Hong Kong',      country: 'Hong Kong',      basePrice: 750,  airline: 'Cathay Pacific',    airlineCode: 'CX', stops: 0, duration: 'PT16H' },
  { iataCode: 'TPE', city: 'Taipei',         country: 'Taiwan',         basePrice: 760,  airline: 'EVA Air',           airlineCode: 'BR', stops: 0, duration: 'PT16H30M' },
  { iataCode: 'PVG', city: 'Shanghai',       country: 'China',          basePrice: 790,  airline: 'Air China',         airlineCode: 'CA', stops: 0, duration: 'PT15H' },
  { iataCode: 'PEK', city: 'Beijing',        country: 'China',          basePrice: 800,  airline: 'Air China',         airlineCode: 'CA', stops: 0, duration: 'PT14H45M' },
  // Southeast Asia (extended)
  { iataCode: 'HKT', city: 'Phuket',         country: 'Thailand',       basePrice: 670,  airline: 'Thai Airways',      airlineCode: 'TG', stops: 1, duration: 'PT19H' },
  { iataCode: 'CNX', city: 'Chiang Mai',     country: 'Thailand',       basePrice: 660,  airline: 'Thai Airways',      airlineCode: 'TG', stops: 1, duration: 'PT19H30M' },
  { iataCode: 'KUL', city: 'Kuala Lumpur',   country: 'Malaysia',       basePrice: 680,  airline: 'Malaysia Airlines', airlineCode: 'MH', stops: 1, duration: 'PT19H' },
  { iataCode: 'DPS', city: 'Bali',           country: 'Indonesia',      basePrice: 700,  airline: 'Singapore Airlines',airlineCode: 'SQ', stops: 1, duration: 'PT20H' },
  { iataCode: 'MNL', city: 'Manila',         country: 'Philippines',    basePrice: 660,  airline: 'Philippine Airlines',airlineCode: 'PR', stops: 1, duration: 'PT19H30M' },
  { iataCode: 'SGN', city: 'Ho Chi Minh City',country: 'Vietnam',       basePrice: 640,  airline: 'Vietnam Airlines',  airlineCode: 'VN', stops: 1, duration: 'PT19H' },
  { iataCode: 'HAN', city: 'Hanoi',          country: 'Vietnam',        basePrice: 635,  airline: 'Vietnam Airlines',  airlineCode: 'VN', stops: 1, duration: 'PT19H30M' },
  // South Asia
  { iataCode: 'DEL', city: 'New Delhi',      country: 'India',          basePrice: 580,  airline: 'Air India',         airlineCode: 'AI', stops: 1, duration: 'PT15H' },
  { iataCode: 'BOM', city: 'Mumbai',         country: 'India',          basePrice: 570,  airline: 'Air India',         airlineCode: 'AI', stops: 1, duration: 'PT15H30M' },
  { iataCode: 'BLR', city: 'Bangalore',      country: 'India',          basePrice: 590,  airline: 'Air India',         airlineCode: 'AI', stops: 1, duration: 'PT16H' },
  { iataCode: 'CMB', city: 'Colombo',        country: 'Sri Lanka',      basePrice: 620,  airline: 'SriLankan Airlines',airlineCode: 'UL', stops: 1, duration: 'PT17H' },
  { iataCode: 'KTM', city: 'Kathmandu',      country: 'Nepal',          basePrice: 610,  airline: 'Air India',         airlineCode: 'AI', stops: 1, duration: 'PT16H30M' },
  // Middle East (extended)
  { iataCode: 'AUH', city: 'Abu Dhabi',      country: 'UAE',            basePrice: 555,  airline: 'Etihad Airways',    airlineCode: 'EY', stops: 0, duration: 'PT12H15M' },
  { iataCode: 'DOH', city: 'Doha',           country: 'Qatar',          basePrice: 540,  airline: 'Qatar Airways',     airlineCode: 'QR', stops: 0, duration: 'PT12H30M' },
  { iataCode: 'AMM', city: 'Amman',          country: 'Jordan',         basePrice: 520,  airline: 'Royal Jordanian',   airlineCode: 'RJ', stops: 1, duration: 'PT13H' },
  { iataCode: 'TLV', city: 'Tel Aviv',       country: 'Israel',         basePrice: 510,  airline: 'El Al',             airlineCode: 'LY', stops: 1, duration: 'PT12H30M' },
  { iataCode: 'IST', city: 'Istanbul',       country: 'Turkey',         basePrice: 490,  airline: 'Turkish Airlines',  airlineCode: 'TK', stops: 0, duration: 'PT11H' },
  // Africa
  { iataCode: 'JNB', city: 'Johannesburg',   country: 'South Africa',   basePrice: 820,  airline: 'South African Airways',airlineCode: 'SA', stops: 1, duration: 'PT18H' },
  { iataCode: 'CPT', city: 'Cape Town',      country: 'South Africa',   basePrice: 840,  airline: 'South African Airways',airlineCode: 'SA', stops: 1, duration: 'PT19H' },
  { iataCode: 'CAI', city: 'Cairo',          country: 'Egypt',          basePrice: 560,  airline: 'EgyptAir',          airlineCode: 'MS', stops: 1, duration: 'PT13H' },
  { iataCode: 'NBO', city: 'Nairobi',        country: 'Kenya',          basePrice: 750,  airline: 'Kenya Airways',     airlineCode: 'KQ', stops: 1, duration: 'PT16H' },
  { iataCode: 'CMN', city: 'Casablanca',     country: 'Morocco',        basePrice: 480,  airline: 'Royal Air Maroc',   airlineCode: 'AT', stops: 1, duration: 'PT10H30M' },
  { iataCode: 'ADD', city: 'Addis Ababa',    country: 'Ethiopia',       basePrice: 720,  airline: 'Ethiopian Airlines',airlineCode: 'ET', stops: 1, duration: 'PT15H30M' },
  { iataCode: 'ACC', city: 'Accra',          country: 'Ghana',          basePrice: 700,  airline: 'Delta Air Lines',   airlineCode: 'DL', stops: 1, duration: 'PT14H' },
  { iataCode: 'DKR', city: 'Dakar',          country: 'Senegal',        basePrice: 680,  airline: 'Air France',        airlineCode: 'AF', stops: 1, duration: 'PT13H30M' },
  // Latin America (extended)
  { iataCode: 'CUN', city: 'Cancún',         country: 'Mexico',         basePrice: 260,  airline: 'American Airlines', airlineCode: 'AA', stops: 0, duration: 'PT4H30M' },
  { iataCode: 'GIG', city: 'Rio de Janeiro', country: 'Brazil',         basePrice: 520,  airline: 'LATAM Airlines',    airlineCode: 'LA', stops: 1, duration: 'PT10H30M' },
  { iataCode: 'BOG', city: 'Bogotá',         country: 'Colombia',       basePrice: 340,  airline: 'Avianca',           airlineCode: 'AV', stops: 1, duration: 'PT7H' },
  { iataCode: 'LIM', city: 'Lima',           country: 'Peru',           basePrice: 380,  airline: 'LATAM Airlines',    airlineCode: 'LA', stops: 1, duration: 'PT8H' },
  { iataCode: 'SCL', city: 'Santiago',       country: 'Chile',          basePrice: 490,  airline: 'LATAM Airlines',    airlineCode: 'LA', stops: 1, duration: 'PT10H' },
  { iataCode: 'EZE', city: 'Buenos Aires',   country: 'Argentina',      basePrice: 530,  airline: 'Aerolíneas Argentinas',airlineCode: 'AR', stops: 1, duration: 'PT11H' },
  { iataCode: 'PTY', city: 'Panama City',    country: 'Panama',         basePrice: 310,  airline: 'Copa Airlines',     airlineCode: 'CM', stops: 0, duration: 'PT5H' },
  { iataCode: 'SJO', city: 'San José',       country: 'Costa Rica',     basePrice: 295,  airline: 'United Airlines',   airlineCode: 'UA', stops: 0, duration: 'PT5H30M' },
  // Caribbean
  { iataCode: 'MBJ', city: 'Montego Bay',    country: 'Jamaica',        basePrice: 280,  airline: 'American Airlines', airlineCode: 'AA', stops: 0, duration: 'PT4H' },
  { iataCode: 'PUJ', city: 'Punta Cana',     country: 'Dominican Republic',basePrice: 260,airline: 'JetBlue',          airlineCode: 'B6', stops: 0, duration: 'PT4H30M' },
  { iataCode: 'SJU', city: 'San Juan',       country: 'Puerto Rico',    basePrice: 240,  airline: 'JetBlue',           airlineCode: 'B6', stops: 0, duration: 'PT3H30M' },
  { iataCode: 'NAS', city: 'Nassau',         country: 'Bahamas',        basePrice: 220,  airline: 'American Airlines', airlineCode: 'AA', stops: 0, duration: 'PT3H' },
  { iataCode: 'AUA', city: 'Aruba',          country: 'Aruba',          basePrice: 290,  airline: 'American Airlines', airlineCode: 'AA', stops: 0, duration: 'PT4H' },
  { iataCode: 'BGI', city: 'Bridgetown',     country: 'Barbados',       basePrice: 350,  airline: 'JetBlue',           airlineCode: 'B6', stops: 0, duration: 'PT5H' },
  // Oceania (extended)
  { iataCode: 'MEL', city: 'Melbourne',      country: 'Australia',      basePrice: 1080, airline: 'Qantas',            airlineCode: 'QF', stops: 1, duration: 'PT21H30M' },
  { iataCode: 'BNE', city: 'Brisbane',       country: 'Australia',      basePrice: 1090, airline: 'Qantas',            airlineCode: 'QF', stops: 1, duration: 'PT22H' },
  { iataCode: 'AKL', city: 'Auckland',       country: 'New Zealand',    basePrice: 1150, airline: 'Air New Zealand',   airlineCode: 'NZ', stops: 1, duration: 'PT22H30M' },
  { iataCode: 'NAN', city: 'Nadi',           country: 'Fiji',           basePrice: 1050, airline: 'Fiji Airways',      airlineCode: 'FJ', stops: 1, duration: 'PT20H' },
  // Central Asia
  { iataCode: 'TAS', city: 'Tashkent',       country: 'Uzbekistan',     basePrice: 960,  airline: 'Uzbekistan Airways',airlineCode: 'HY', stops: 1, duration: 'PT14H30M' },
  { iataCode: 'ALA', city: 'Almaty',         country: 'Kazakhstan',     basePrice: 990,  airline: 'Air Astana',        airlineCode: 'KC', stops: 1, duration: 'PT15H' },
  { iataCode: 'FRU', city: 'Bishkek',        country: 'Kyrgyzstan',     basePrice: 1010, airline: 'Turkish Airlines',  airlineCode: 'TK', stops: 1, duration: 'PT15H30M' },
  { iataCode: 'DYU', city: 'Dushanbe',       country: 'Tajikistan',     basePrice: 1040, airline: 'Turkish Airlines',  airlineCode: 'TK', stops: 1, duration: 'PT15H45M' },
  { iataCode: 'ASB', city: 'Ashgabat',       country: 'Turkmenistan',   basePrice: 1080, airline: 'Turkmenistan Airlines',airlineCode: 'T5', stops: 1, duration: 'PT16H' },
  // North Africa (extended)
  { iataCode: 'TUN', city: 'Tunis',          country: 'Tunisia',        basePrice: 690,  airline: 'Tunisair',          airlineCode: 'TU', stops: 1, duration: 'PT10H' },
  { iataCode: 'ALG', city: 'Algiers',        country: 'Algeria',        basePrice: 720,  airline: 'Air Algérie',       airlineCode: 'AH', stops: 1, duration: 'PT10H30M' },
  { iataCode: 'HRG', city: 'Hurghada',       country: 'Egypt',          basePrice: 650,  airline: 'EgyptAir',          airlineCode: 'MS', stops: 1, duration: 'PT12H' },
];

function makeDemoHistory(basePrice: number, seed: number): PricePoint[] {
  const points: PricePoint[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const seasonal = Math.sin((d.getMonth() / 12) * Math.PI * 2 - 1.2) * 0.15;
    const destVariance = Math.sin(seed * 0.37 + i * 0.9) * 0.07;
    points.push({ month, price: Math.round(basePrice * (1 + seasonal + destVariance)) });
  }
  return points;
}

// Plausible layover airports for each 1-stop demo destination (from a US origin)
// prettier-ignore
const DEMO_LAYOVERS: Record<string, string[]> = {
  // Europe via European hubs
  FCO: ['FRA'],  ATH: ['FRA'],  VIE: ['FRA'],  NAP: ['FRA'],  WAW: ['FRA'],
  PRG: ['FRA'],  BUD: ['FRA'],  BEG: ['FRA'],  TLV: ['FRA'],  AMM: ['FRA'],
  ARN: ['AMS'],  CPH: ['AMS'],  OSL: ['AMS'],  HEL: ['AMS'],
  CAI: ['FRA'],  HRG: ['FRA'],  TUN: ['CDG'],  ALG: ['CDG'],
  // Africa
  JNB: ['AMS'],  CPT: ['AMS'],  NBO: ['AMS'],
  CMN: ['CDG'],  ADD: ['CDG'],  ACC: ['CDG'],  DKR: ['CDG'],
  // Asia via Asian hubs
  BKK: ['NRT'],  HKT: ['NRT'],  CNX: ['NRT'],
  KUL: ['ICN'],  DPS: ['ICN'],  MNL: ['ICN'],  SGN: ['ICN'],  HAN: ['ICN'],
  DEL: ['DXB'],  BOM: ['DXB'],  BLR: ['DXB'],  CMB: ['DXB'],  KTM: ['DXB'],
  // Central Asia via Istanbul
  TAS: ['IST'],  ALA: ['IST'],  FRU: ['IST'],  DYU: ['IST'],  ASB: ['IST'],
  // Latin America via Miami
  GRU: ['MIA'],  GIG: ['MIA'],  BOG: ['MIA'],  LIM: ['MIA'],  SCL: ['MIA'],  EZE: ['MIA'],
  // Oceania via LA
  SYD: ['LAX'],  MEL: ['LAX'],  BNE: ['LAX'],  AKL: ['LAX'],  NAN: ['LAX'],
};

const DEST_DAY_OFFSETS: Record<string, number> = {
  // United States domestic
  ORD: 8, LAX: 12, MIA: 10, ATL: 7, DFW: 14, DEN: 9,
  SEA: 16, BOS: 6, LAS: 18, SFO: 11, PHX: 13, MSP: 20, DTW: 15, IAD: 22, HNL: 17,
  // Western Europe
  LHR: 12, CDG: 8,  FCO: 10, AMS: 9,  MAD: 14, BCN: 17, FRA: 11, LIS: 7,
  ATH: 20, VIE: 13, MUC: 6,  ZRH: 18, DUB: 15, BRU: 22, NAP: 9,  OPO: 16,
  // Scandinavia
  ARN: 16, CPH: 9,  OSL: 21, HEL: 13,
  // Eastern Europe
  WAW: 11, PRG: 18, BUD: 7,  BEG: 24,
  // East Asia
  NRT: 15, KIX: 8,  ICN: 13, HKG: 18, TPE: 21, PVG: 10, PEK: 17,
  // Southeast Asia
  BKK: 9,  HKT: 22, CNX: 14, SIN: 19, KUL: 11, DPS: 23, MNL: 14, SGN: 7, HAN: 18,
  // South Asia
  DEL: 12, BOM: 6,  BLR: 19, CMB: 24, KTM: 10,
  // Middle East
  DXB: 11, AUH: 20, DOH: 8,  AMM: 15, TLV: 22, IST: 9,
  // Africa
  JNB: 17, CPT: 24, CAI: 11, NBO: 8,  CMN: 20, ADD: 13, ACC: 16, DKR: 7,
  // Latin America
  MEX: 14, CUN: 8,  GRU: 22, GIG: 17, BOG: 10, LIM: 21, SCL: 12, EZE: 26, PTY: 7, SJO: 19,
  // Caribbean
  MBJ: 14, PUJ: 20, SJU: 9,  NAS: 16, AUA: 23, BGI: 11,
  // Oceania
  SYD: 17, MEL: 20, BNE: 9,  AKL: 24, NAN: 14,
  // Central Asia
  TAS: 11, ALA: 16, FRU: 22, DYU: 8,  ASB: 19,
  // North Africa (extended)
  TUN: 13, ALG: 7,  HRG: 21,
};

const CABIN_PRICE_MULTIPLIER: Record<string, number> = {
  economy: 1,
  premium_economy: 1.8,
  business: 3.5,
  first: 6.0,
};

function makeDemoResults(
  origin: string,
  destinationCodes: string[],
  dateRanges: DateRange[],
  tripDays: number,
  cabinClass = 'economy'
): SearchResult[] {
  const pool = DEMO_DESTINATIONS.filter((d) => destinationCodes.includes(d.iataCode));
  const selected = pool.length > 0 ? pool : DEMO_DESTINATIONS;

  // Realistic departure hours spread across the day
  const DEP_HOURS = [7, 9, 6, 13, 17, 11, 8, 20, 14, 10, 15, 18];

  return selected.slice(0, 4).map((dest, i) => {
    const range = dateRanges[i % Math.max(dateRanges.length, 1)];
    const rangeStart = new Date((range?.start ?? new Date().toISOString().split('T')[0]) + 'T00:00:00');
    const day = DEST_DAY_OFFSETS[dest.iataCode] ?? (8 + (i * 3) % 15);
    rangeStart.setDate(day);
    const depDate = rangeStart.toISOString().split('T')[0];
    const retDate = new Date(rangeStart.getTime() + tripDays * 86400000).toISOString().split('T')[0];

    const monthIndex = rangeStart.getMonth();
    const seasonalFactor = [1.05, 1.0, 1.02, 0.98, 1.0, 1.15, 1.2, 1.18, 1.05, 0.97, 0.95, 1.1][monthIndex];
    const destFactor = 1 + Math.sin(i * 1.7) * 0.06;
    const cabinMultiplier = CABIN_PRICE_MULTIPLIER[cabinClass] ?? 1;
    const price = Math.round(dest.basePrice * seasonalFactor * destFactor * cabinMultiplier);

    const history = makeDemoHistory(dest.basePrice, i);
    const historicalLow = Math.min(...history.map((p) => p.price));
    const avg12m = history.reduce((s, p) => s + p.price, 0) / history.length;
    const { rating, percent } = dealRating(price, historicalLow);

    const durationMatch = dest.duration.match(/(\d+)H(?:(\d+)M)?/);
    const durationHours = parseInt(durationMatch?.[1] ?? '0') + Math.round(parseInt(durationMatch?.[2] ?? '0') / 60);
    const departureHour = DEP_HOURS[i % DEP_HOURS.length];
    const arrivalHour = (departureHour + durationHours) % 24;
    const layovers = dest.stops > 0 ? DEMO_LAYOVERS[dest.iataCode] : undefined;

    return {
      id: `demo-${origin}-${dest.iataCode}-${i}`,
      origin,
      destination: dest.iataCode,
      destinationName: `${dest.city}, ${dest.country}`,
      destinationCity: dest.city,
      destinationCountry: dest.country,
      departureDate: depDate,
      departureHour,
      arrivalHour,
      returnLeg: {
        airline: dest.airline,
        airlineCode: dest.airlineCode,
        stops: dest.stops,
        layovers,
        duration: dest.duration,
        departureHour: 10,
        arrivalHour: (10 + durationHours) % 24,
      },
      returnDate: retDate,
      price,
      currency: 'USD',
      airline: dest.airline,
      airlineCode: dest.airlineCode,
      stops: dest.stops,
      layovers,
      duration: dest.duration,
      historicalLow,
      avg12m,
      dealRating: rating,
      dealPercent: percent,
      priceHistory: history,
      dataSource: 'demo',
    } as SearchResult;
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isDomesticRoute(origin: string, dest: string): boolean {
  const o = getAirportInfo(origin);
  const d = getAirportInfo(dest);
  return o.country !== '' && o.country === d.country;
}

function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function calcHistory(pricePoints: PricePoint[]): { historicalLow: number | null; avg12m: number | null } {
  if (pricePoints.length === 0) return { historicalLow: null, avg12m: null };
  const prices = pricePoints.map((p) => p.price);
  return {
    historicalLow: Math.min(...prices),
    avg12m: prices.reduce((a, b) => a + b, 0) / prices.length,
  };
}

async function cachePriceData(
  origin: string,
  destination: string,
  pricePoints: PricePoint[],
  currentPrice: number
): Promise<void> {
  try {
    if (pricePoints.length > 0) {
      await savePriceSnapshots(origin, destination, pricePoints, 'serpapi');
      await updatePriceSummary(origin, destination, pricePoints, currentPrice);
    }
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    await savePriceSnapshots(origin, destination, [{ month: currentMonth, price: currentPrice }], 'user_search');
  } catch {
    // Supabase not configured — skip caching
  }
}

function amadeusLeg(itinerary: AmadeusItinerary | undefined, airlineCode: string) {
  const segments = itinerary?.segments ?? [];
  const layovers = segments.slice(0, -1).map((s) => s.arrival.iataCode).filter(Boolean);
  return {
    airline: airlineCode,
    airlineCode,
    stops: Math.max(0, segments.length - 1),
    layovers: layovers.length > 0 ? layovers : undefined,
    duration: itinerary?.duration ?? 'PT0H',
    ...legTimes(segments[0]?.departure?.at, segments[segments.length - 1]?.arrival?.at),
  };
}

function mapAmadeusOffers(offers: AmadeusFlightOffer[], fallbackDeparture: string, fallbackReturn?: string): FlightResult[] {
  return offers
    .filter((o) => parseFloat(o.price.total) > 0)
    .map((o) => {
      const [outbound, inbound] = o.itineraries;
      const airlineCode = o.validatingAirlineCodes[0] ?? '';
      return {
        ...amadeusLeg(outbound, airlineCode),
        price: parseFloat(o.price.total),
        departureDate: parseLocalTime(outbound?.segments[0]?.departure?.at).date ?? fallbackDeparture,
        returnDate: parseLocalTime(inbound?.segments[0]?.departure?.at).date ?? fallbackReturn,
        returnLeg: inbound ? amadeusLeg(inbound, airlineCode) : undefined,
      };
    })
    .sort((a, b) => a.price - b.price);
}

type DataSource = 'tequila' | 'serpapi' | 'amadeus';

/** Asks each provider in turn until one has flights. `failed` means nobody did and at least one couldn't answer. */
async function searchFlightsWithFallback(
  origin: string,
  destination: string,
  departureDate: string,
  returnDate?: string,
  cabinClass = 'economy',
  reuseSeconds = SEARCH_REUSE_SECONDS,
  exactDate = false
): Promise<ProviderReply & { dataSource: DataSource }> {
  const providers: [DataSource, () => Promise<ProviderReply>][] = [
    ['tequila', () => searchFlightsTequila(origin, destination, departureDate, returnDate, cabinClass, exactDate)],
    ['serpapi', () => searchFlights(origin, destination, departureDate, returnDate, cabinClass, reuseSeconds)],
    ['amadeus', async () => ({
      flights: mapAmadeusOffers(
        await getFlightOffers(origin, destination, departureDate, returnDate, 1, cabinClass), departureDate, returnDate
      ),
      pricePoints: [],
    })],
  ];

  let failed = false;
  for (const [dataSource, search] of providers) {
    const reply = await search().catch((err): ProviderReply => {
      console.error(`[${dataSource}]`, err);
      return { flights: [], pricePoints: [], failed: true };
    });
    if (reply.flights.length > 0) {
      console.log(`[search] ${origin}→${destination} ${departureDate}: ${dataSource} (${reply.flights.length} results)`);
      return { ...reply, failed: false, dataSource };
    }
    failed ||= reply.failed ?? false;
  }
  console.warn(`[search] ${origin}→${destination} ${departureDate}: no flights${failed ? ', and a provider failed' : ''}`);
  return { flights: [], pricePoints: [], failed, dataSource: 'serpapi' };
}

/** Recent Aviasales fares on any day of the search window, in the months that are being searched. */
async function findAviasalesFaresInWindow(
  origin: string,
  destination: string,
  searchDates: string[],
  { flexibility, customDateStart, customDateEnd }: SearchParams,
  tripDays?: number
): Promise<FlightResult[]> {
  const window = getSearchWindow(flexibility, customDateStart, customDateEnd);
  if (!window) return [];
  const months = [...new Set(searchDates.map((date) => date.slice(0, 7)))];
  const fares = await Promise.all(months.map((month) => findAviasalesFares(origin, destination, month, tripDays)));
  return fares.flat().filter((fare) => fare.departureDate >= window.start && fare.departureDate <= window.end);
}

function buildResult(
  origin: string,
  destCode: string,
  flight: FlightResult,
  pricePoints: PricePoint[],
  dataSource: string = 'serpapi'
): SearchResult {
  const info = getAirportInfo(destCode);
  const { historicalLow, avg12m } = calcHistory(pricePoints);
  const { rating, percent } = dealRating(flight.price, historicalLow);

  return {
    ...flight,
    id: `${origin}-${destCode}-${flight.departureDate}`,
    origin,
    destination: destCode,
    destinationName: [info.city, info.country].filter(Boolean).join(', '),
    destinationCity: info.city,
    destinationCountry: info.country,
    currency: 'USD',
    historicalLow,
    avg12m,
    dealRating: rating,
    dealPercent: percent,
    priceHistory: pricePoints,
    dataSource,
  };
}

/** Vercel stops a search at 60 seconds. Finishing first means the visitor keeps what was found. */
const SEARCH_DEADLINE_MS = 50_000;

/** Waits for all the work, or for the deadline. Resolves to whether everything finished. */
export async function finishedInTime(work: Promise<unknown>, deadlineMs = SEARCH_DEADLINE_MS): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), deadlineMs);
  });
  try {
    return await Promise.race([work.then(() => true), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/** How many of the planned lookups got an answer, even if the answer was "no flights". */
export interface SearchCoverage {
  checked: number;
  planned: number;
}

/** Up to `max` departure dates, spread across the days someone could leave. */
export function planSearchDates(params: SearchParams, intervalDays: number, max: number): string[] {
  const { flexibility, customDateStart, customDateEnd, tripDays = 7, tripType } = params;
  let dates = generateSearchDates(flexibility, customDateStart, customDateEnd, intervalDays);
  if (!isExactDate(flexibility, customDateStart, customDateEnd)) {
    const lastBookable = daysFromToday(BOOKABLE_DAYS - (tripType === 'oneway' ? 0 : tripDays));
    dates = dates.filter((date) => date <= lastBookable);
  }
  return spreadDates(dates, max);
}

/** The airports to check for a destination. A region's are ordered so the first 6 span different countries. */
export async function searchTargets(destination: string): Promise<{ codes: string[]; isMultiDest: boolean }> {
  const codes = await resolveDestination(destination);
  const isMultiDest = !!resolveRegionAirports(destination) || codes.length > 1;
  return { codes: codes.slice(0, isMultiDest ? 6 : 1), isMultiDest };
}

export async function orchestrateSearch(
  params: SearchParams,
  onBatch?: (results: SearchResult[]) => void,
  options: {
    alertDay?: number;
    onCoverage?: (coverage: SearchCoverage) => void;
    /** Checks exactly these dates, instead of choosing them. Used when a hotel is priced for each one too. */
    dates?: string[];
  } = {}
): Promise<SearchResult[]> {
  const { origin, destination, flexibility, customDateStart, customDateEnd, tripDays = 7, cabinClass = 'economy', travelers = 1, maxBudget, tripType = 'roundtrip' } = params;
  const isOneWay = tripType === 'oneway';
  // Aviasales has economy prices only, up to two days old, which is too old for an alert.
  const useAviasales = cabinClass === 'economy' && options.alertDay === undefined;
  // An alert email must quote today's price, so alert checks never reuse an earlier lookup.
  const reuseSeconds = options.alertDay !== undefined ? 0 : SEARCH_REUSE_SECONDS;

  const exactDate = isExactDate(flexibility, customDateStart, customDateEnd);

  const destinationCodes = await resolveDestination(destination);
  if (!destinationCodes.length) return [];

  if (isMockMode()) {
    console.log('[search] MOCK MODE — returning sample data, no API calls made');
    // Sample flights leave on a fixed day of the month, which may have passed in this one.
    const allRanges = getDateRanges(flexibility, customDateStart, customDateEnd);
    const laterRanges = allRanges.filter((range) => range.start > daysFromToday(0));
    const dateRanges = laterRanges.length ? laterRanges : allRanges;
    const demoResults = makeDemoResults(origin, destinationCodes, dateRanges, tripDays, cabinClass);
    onBatch?.(demoResults);
    options.onCoverage?.({ checked: 1, planned: 1 });
    return demoResults;
  }

  const dateRanges = getDateRanges(flexibility, customDateStart, customDateEnd);
  if (!dateRanges.length) return [];

  const isMultiDest = !!resolveRegionAirports(destination) || destinationCodes.length > 1;
  const allResults: SearchResult[] = [];
  // Every fare found, not only the cheapest one shown.
  const foundFares: FoundFare[] = [];

  // Single-dest: weekly scan, thinned to MAX_DATES_SINGLE for long windows. Results show one
  // card per month, so every month in the window still gets at least one date.
  // Multi-dest: monthly scan, thinned to MAX_DATES_PER_REGION_DESTINATION.
  // Domestic routes: thinned to MAX_DATES_DOMESTIC, across the whole window.
  const isDomestic = !isMultiDest && isDomesticRoute(origin, destinationCodes[0] ?? '');
  let searchDates = options.dates ?? planSearchDates(
    params,
    isMultiDest ? 28 : 7,
    isMultiDest ? MAX_DATES_PER_REGION_DESTINATION : isDomestic ? MAX_DATES_DOMESTIC : MAX_DATES_SINGLE
  );
  if (options.alertDay !== undefined) {
    // Alerts run every day, so each run checks the next few dates instead of all of them.
    searchDates = rotateDates(searchDates, isMultiDest ? ALERT_DATES_PER_DAY_REGION : ALERT_DATES_PER_DAY_SINGLE, options.alertDay);
  }
  if (!searchDates.length) return [];

  // Region/multi-destination: airports are ordered by country diversity, so the first 6 span
  // different cities. Results show the cheapest flight per destination and month.
  const window = getSearchWindow(flexibility, customDateStart, customDateEnd);
  const targets = destinationCodes.slice(0, isMultiDest ? 6 : 1);
  const withinBudget = (r: SearchResult) => !maxBudget || maxBudget <= 0 || r.price <= maxBudget;
  let checked = 0;
  let finished = false;

  const work = Promise.all(
    targets.map(async (destCode) => {
      const combinedPricePoints: PricePoint[] = [];
      let lowest = Infinity;

      // Aviasales first, because its prices are free and open the same ticket. Its fares carry no
      // price history or rating: those come from Google Flights, and the two are never compared.
      const aviasalesFares = useAviasales
        ? await findAviasalesFaresInWindow(origin, destCode, searchDates, params, isOneWay ? undefined : tripDays)
        : [];
      if (finished) return;
      const aviasalesResults = aviasalesFares.map((fare) => buildResult(origin, destCode, fare, [], 'aviasales'));
      allResults.push(...aviasalesResults);
      const shown = aviasalesResults.filter(withinBudget);
      if (shown.length) onBatch?.(shown);
      // A date whose Aviasales fare is over budget is still looked up, as Google may have a cheaper one.
      const priced = new Set(shown.map((fare) => fare.departureDate));
      checked += searchDates.filter((dep) => priced.has(dep)).length;

      await Promise.all(
        searchDates.filter((dep) => !priced.has(dep)).map(async (dep) => {
          const { flights, pricePoints, dataSource, failed } = await searchFlightsWithFallback(
            origin, destCode, dep, isOneWay ? undefined : addDays(dep, tripDays), cabinClass, reuseSeconds, exactDate
          );
          if (finished) return;
          if (!failed) checked++;
          // Kiwi also looks at the two days after each date, which can run past the last day chosen.
          const best = flights.find((f) => dataSource !== 'tequila' || !window || f.departureDate <= window.end);
          if (!best) return;
          if (dataSource === 'serpapi') foundFares.push(...flights.map((f) => ({ ...f, origin, destination: destCode })));
          const result = buildResult(origin, destCode, best, pricePoints, dataSource);
          allResults.push(result);
          if (withinBudget(result)) onBatch?.([result]);
          combinedPricePoints.push(...pricePoints);
          lowest = Math.min(lowest, best.price);
        })
      );

      if (lowest < Infinity) cachePriceData(origin, destCode, combinedPricePoints, lowest);
    })
  );
  await finishedInTime(work);
  finished = true;
  options.onCoverage?.({ checked, planned: targets.length * searchDates.length });

  // Public route pages show these fares, so that they never need a search of their own.
  if (!isOneWay && cabinClass === 'economy') {
    await saveRouteFares(foundFares, tripDays);
  }

  return mergeAndDeduplicateResults(allResults.filter(withinBudget));
}
