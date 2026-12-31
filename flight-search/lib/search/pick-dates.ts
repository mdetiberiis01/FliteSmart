export interface PickedDates {
  start: string; // YYYY-MM-DD, or '' when not picked yet
  end: string;
}

/**
 * What a tap on a calendar day does. The first tap sets the earliest date and the second the
 * latest. A tap after that, or on a day before the first one, starts again.
 */
export function pickDay(day: string, { start, end }: PickedDates, oneDate = false): PickedDates {
  if (oneDate) return { start: day, end: day };
  if (start && !end && day >= start) return { start, end: day };
  return { start: day, end: '' };
}
