/**
 * Limits on how many paid provider lookups one action may trigger.
 * SerpApi's $25 plan includes 1,000 searches a month, so these are the main cost control.
 */

/** One destination: 18 keeps every week of a season, and every third week of a year. */
export const MAX_DATES_SINGLE = 18;

/** One destination in the same country. */
export const MAX_DATES_DOMESTIC = 16;

/** Airlines sell seats about this many days ahead. Later dates would be paid for and come back empty. */
export const BOOKABLE_DAYS = 330;

/** Region or "anywhere": 6 dates for each of 6 destinations, 36 lookups at most. */
export const MAX_DATES_PER_REGION_DESTINATION = 6;

/**
 * Hotels: one lookup prices every hotel in a city for one pair of dates. 12 dates cover each
 * month of a year, or every week of a season.
 */
export const MAX_HOTEL_DATES_SINGLE = 12;
export const MAX_HOTEL_DATES_PER_REGION_DESTINATION = 3;

/**
 * Flight + hotel needs two lookups a date, so it checks fewer dates than a flight search: 24
 * lookups for one destination and 36 for a region, no more than the largest flight search.
 */
export const MAX_COMBO_DATES_SINGLE = 12;
export const MAX_COMBO_DATES_PER_REGION_DESTINATION = 3;

/** Each daily alert check looks at a few dates, and moves on to the next few tomorrow. */
export const ALERT_DATES_PER_DAY_SINGLE = 3;
export const ALERT_DATES_PER_DAY_REGION = 1;

/**
 * Lookups one daily alert run may use across everyone's alerts: 5 cities, or 2 regions and a city.
 * That is about 450 a month, which leaves over half the plan for searches on the site.
 * People who watch the same trip share its lookups. Alerts that do not fit wait their turn.
 */
export const ALERT_LOOKUPS_PER_RUN = 15;

/** Active alerts one person may have. Someone who hasn't confirmed their email yet gets fewer. */
export const MAX_ALERTS_PER_PERSON = 10;
export const MAX_ALERTS_UNCONFIRMED = 3;

/** Lookups one alert check uses, given how many airports its destination covers. */
export function alertCheckCost(airportCount: number): number {
  return airportCount > 1 ? Math.min(airportCount, 6) * ALERT_DATES_PER_DAY_REGION : ALERT_DATES_PER_DAY_SINGLE;
}

/**
 * Limits on visitors' paid lookups. Saved replies don't count, and price alerts aren't limited here.
 * 40 a day covers one "Anywhere" search, or a few searches to one city.
 */
export const VISITOR_LOOKUPS_PER_DAY = 40;
export const SIGNED_IN_LOOKUPS_PER_DAY = 80;
/** People who share an internet connection also share this many times one person's limit. */
export const NETWORK_MULTIPLE = 3;
/** All visitors together, in one SerpApi billing month. */
export const SITE_LOOKUPS_PER_MONTH = 750;
/** Visitors' searches also stop once the plan has only this many lookups left, to keep alerts running. */
export const LOOKUPS_KEPT_FOR_ALERTS = 250;

/** How long an identical provider lookup is reused before it is paid for again. */
export const SEARCH_REUSE_SECONDS = 12 * 60 * 60;
export const TRENDING_REUSE_SECONDS = 3 * 24 * 60 * 60;

/** Picks up to `max` dates spread evenly across the list, always keeping the first and last. */
export function spreadDates(dates: string[], max: number): string[] {
  if (dates.length <= max) return dates;
  if (max <= 1) return dates.slice(0, Math.max(max, 0));
  const step = (dates.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => dates[Math.round(i * step)]);
}

/**
 * Picks the dates to check on a given day. Every date is covered once per cycle. Each
 * cycle starts one slice later, so an alert that only runs every other day (after an
 * email, the next day is skipped) still reaches all of its dates.
 */
export function rotateDates(dates: string[], perDay: number, dayNumber: number): string[] {
  if (dates.length <= perDay) return dates;
  const slices = Math.ceil(dates.length / perDay);
  const start = ((dayNumber + Math.floor(dayNumber / slices)) % slices) * perDay;
  return dates.slice(start, start + perDay);
}

export function dayNumber(now = new Date()): number {
  return Math.floor(now.getTime() / (24 * 60 * 60 * 1000));
}
