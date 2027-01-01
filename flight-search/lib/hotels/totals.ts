import type { Hotel, StayResult } from '@/types/stay';

/** Google prices one room at a time, so a group is priced as rooms of two. */
export const GUESTS_PER_ROOM = 2;
/** Google Hotels doesn't price longer stays. */
export const MAX_NIGHTS = 30;

export function roomsFor(travelers: number): number {
  return Math.ceil(travelers / GUESTS_PER_ROOM);
}

/** What the whole group pays for the stay, plus their plane tickets when there is a flight. */
export function tripTotal(hotel: Pick<Hotel, 'stayPrice'>, rooms: number, flightPerPerson = 0, travelers = 0): number {
  return hotel.stayPrice * rooms + flightPerPerson * travelers;
}

/** Cheapest first. A total that may be missing taxes looks cheaper than it is, so it comes after full ones. */
export function byTotal(a: StayResult, b: StayResult): number {
  return Number(b.hotels[0].taxesIncluded) - Number(a.hotels[0].taxesIncluded) || a.total - b.total;
}
