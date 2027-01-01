/** Dates here are calendar days, so they are always read in UTC and never shift. */
export function formatDay(date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  return new Date(date).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
}

/** "Feb 7 – 14", or "Feb 23 – Mar 2". */
export function formatTrip(departure: string, returnDate?: string): string {
  if (!returnDate) return formatDay(departure);
  const sameMonth = departure.slice(0, 7) === returnDate.slice(0, 7);
  return `${formatDay(departure)} – ${sameMonth ? Number(returnDate.slice(8, 10)) : formatDay(returnDate)}`;
}

export const stopsLabel = (stops: number) => (stops === 0 ? 'nonstop' : `${stops} stop${stops === 1 ? '' : 's'}`);
