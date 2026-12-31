import { describe, expect, it } from 'vitest';
import { pickDay } from '@/lib/search/pick-dates';

const none = { start: '', end: '' };

describe('picking days on the calendar', () => {
  it('asks for a second date after the first', () => {
    const first = pickDay('2027-03-05', none);
    expect(first).toEqual({ start: '2027-03-05', end: '' });
    expect(pickDay('2027-03-12', first)).toEqual({ start: '2027-03-05', end: '2027-03-12' });
    expect(pickDay('2027-03-05', first)).toEqual({ start: '2027-03-05', end: '2027-03-05' });
  });

  it('starts again on an earlier day, or once both are picked', () => {
    expect(pickDay('2027-03-01', { start: '2027-03-05', end: '' })).toEqual({ start: '2027-03-01', end: '' });
    expect(pickDay('2027-03-08', { start: '2027-03-05', end: '2027-03-12' })).toEqual({ start: '2027-03-08', end: '' });
  });

  it('needs only one tap for a single date', () => {
    expect(pickDay('2027-03-05', none, true)).toEqual({ start: '2027-03-05', end: '2027-03-05' });
  });
});
