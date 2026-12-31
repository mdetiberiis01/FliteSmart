/** Reads provider timestamps such as "2027-03-02 09:05" or "2027-03-02T09:05:00", as local airport time. */
export interface LocalTime {
  date?: string; // YYYY-MM-DD
  hour?: number;
  time?: string; // HH:MM
}

export function parseLocalTime(value?: string): LocalTime {
  const match = value?.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/);
  if (!match) return {};
  return { date: match[1], hour: parseInt(match[2], 10), time: `${match[2].padStart(2, '0')}:${match[3]}` };
}

export function dayOffset(from?: string, to?: string): number | undefined {
  if (!from || !to) return undefined;
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** The departure and arrival fields shared by outbound and return legs. */
export function legTimes(departure?: string, arrival?: string) {
  const dep = parseLocalTime(departure);
  const arr = parseLocalTime(arrival);
  return {
    departureHour: dep.hour,
    departureTime: dep.time,
    arrivalHour: arr.hour,
    arrivalTime: arr.time,
    arrivalDayOffset: dayOffset(dep.date, arr.date),
  };
}

export function minutesToIsoDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `PT${h}H${m}M` : `PT${h}H`;
}
