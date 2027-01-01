import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

/** Somewhere to stay: a city, town, island, state or country. It doesn't need an airport. */
export interface StayPlace {
  name: string;
  /** What comes after the name, such as "Maine, United States". Empty for a country. */
  area: string;
  /** Both together. Unique, so it also identifies the place. */
  label: string;
}

interface Entry {
  place: StayPlace;
  key: string;
  fullKey: string;
  /** The name and country, without the region between them. */
  countryKey: string;
  otherNames: string[]; // those that start with "=" count as much as the main name
  score: number;
}

// prettier-ignore
const STATES: Record<string, string> = {
  al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california', co: 'colorado', ct: 'connecticut',
  de: 'delaware', dc: 'district of columbia', fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois',
  in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland',
  ma: 'massachusetts', mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri', mt: 'montana',
  ne: 'nebraska', nv: 'nevada', nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico', ny: 'new york',
  nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon', pa: 'pennsylvania',
  ri: 'rhode island', sc: 'south carolina', sd: 'south dakota', tn: 'tennessee', tx: 'texas', ut: 'utah',
  vt: 'vermont', va: 'virginia', wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming',
  // Canada and Australia
  ab: 'alberta', bc: 'british columbia', mb: 'manitoba', nb: 'new brunswick', ns: 'nova scotia', on: 'ontario',
  qc: 'quebec', sk: 'saskatchewan', nsw: 'new south wales', qld: 'queensland', vic: 'victoria',
  uk: 'united kingdom', us: 'united states', usa: 'united states',
};
const LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th' };
const SHORT_WORDS: Record<string, string> = { st: 'saint', ft: 'fort', mt: 'mount', koh: 'ko' };

/** Lower case, with no accents or punctuation, so "St. Moritz" and "saint moritz" are the same. */
function simplify(text: string): string {
  if (/^[a-z]+$/i.test(text) && text.length > 3) return text.toLowerCase();
  return text.normalize('NFD').replace(/[\u0300-\u036f'’‘.]/g, '').toLowerCase()
    .replace(/[øłđðıßæœþ]/g, (c) => LETTERS[c])
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    .replace(/\b(st|ft|mt|koh)\b/g, (word) => SHORT_WORDS[word]);
}

let entries: Entry[] | undefined;

/** Best known first. Built by scripts/build-places.py from GeoNames. */
function allPlaces(): Entry[] {
  if (entries) return entries;
  const simpleAreas = new Map<string, string>();
  const text = gunzipSync(readFileSync(path.join(process.cwd(), 'data/places.tsv.gz'))).toString('utf8');
  const simpleArea = (area: string) => {
    if (!simpleAreas.has(area)) simpleAreas.set(area, simplify(area));
    return simpleAreas.get(area);
  };
  entries = text.trimEnd().split('\n').map((line) => {
    const [name, region, country, otherNames, score] = line.split('\t');
    const area = [region, country].filter(Boolean).join(', ');
    const label = [name, area].filter(Boolean).join(', ');
    // "Washington, D.C." is a full match for "washington".
    const key = simplify(name.split(',')[0]);
    return {
      place: { name, area, label },
      key,
      fullKey: `${key} ${simpleArea(area)}`,
      countryKey: region ? `${key} ${simpleArea(country)}` : '',
      otherNames: otherNames ? otherNames.split('|') : [],
      score: Number(score),
    };
  });
  return entries;
}

/** The place a search names, if it is one of ours. */
export function findPlace(label: string): StayPlace | undefined {
  return allPlaces().find(({ place }) => place.label === label)?.place;
}

/** Places that match what someone has typed, best first. */
export function searchPlaces(text: string, limit = 8): StayPlace[] {
  const typed = simplify(text);
  if (typed.length < 2) return [];
  const found = match(typed, limit);
  if (found.length) return found;

  // "Richmond, VA" and "London, UK"
  const spelledOut = typed.replace(/ (\w{2,3})$/, (all, short) => (STATES[short] ? ` ${STATES[short]}` : all));
  if (spelledOut !== typed) {
    const byState = match(spelledOut, limit);
    if (byState.length) return byState;
  }
  // "Florence, Tuscany": we leave the region out where the country is enough.
  const [name, rest] = text.split(',', 2);
  return rest === undefined ? [] : match(simplify(name), limit);
}

/** How much better a full match is. Scores are 10 times a logarithm, so 10 is a tenfold lead. */
const FULL_MATCH = 1000;
/** Three letters are usually the start of a longer name: "par" is Paris before Par in Cornwall. */
const SHORT_FULL_MATCH = 15;
/** Another name counts for less, because GeoNames lists many that few people use. */
const OTHER_NAME = -25;

function match(typed: string, limit: number): StayPlace[] {
  const full = typed.length > 3 ? FULL_MATCH : SHORT_FULL_MATCH;
  const direct: { place: StayPlace; score: number }[] = [];
  const inside: StayPlace[] = [];
  const otherwise: StayPlace[] = [];
  for (const { place, key, fullKey, countryKey, otherNames, score } of allPlaces()) {
    if (key === typed || otherNames.includes(`=${typed}`)) direct.push({ place, score: score + full });
    else if (otherNames.includes(typed)) direct.push({ place, score: score + full + OTHER_NAME });
    else if (fullKey.startsWith(typed) || countryKey.startsWith(typed)) direct.push({ place, score });
    else if (key.includes(` ${typed}`)) inside.push(place);
    // "Firenz" finds Florence.
    else if (typed.length >= 4 && otherNames.some((other) => other.startsWith(typed))) otherwise.push(place);
  }
  const found = [...direct.sort((a, b) => b.score - a.score).map(({ place }) => place), ...inside];
  return (found.length ? found : otherwise).slice(0, limit);
}
