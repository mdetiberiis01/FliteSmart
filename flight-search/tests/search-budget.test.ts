import { describe, expect, it } from 'vitest';
import { rotateDates, spreadDates } from '@/lib/search/search-budget';

const dates = Array.from({ length: 52 }, (_, i) => `d${i}`);

describe('spreadDates', () => {
  it('leaves short lists alone', () => {
    expect(spreadDates(dates.slice(0, 17), 18)).toEqual(dates.slice(0, 17));
  });

  it('spreads evenly without repeats and keeps both ends', () => {
    const picked = spreadDates(dates, 18);
    expect(new Set(picked).size).toBe(18);
    expect(picked[0]).toBe('d0');
    expect(picked.at(-1)).toBe('d51');
  });

  it('handles limits of one and zero', () => {
    expect(spreadDates(dates, 1)).toEqual(['d0']);
    expect(spreadDates(dates, 0)).toEqual([]);
  });
});

describe('rotateDates', () => {
  it('covers every date once per cycle', () => {
    const list = dates.slice(0, 17);
    const seen = [102, 103, 104, 105, 106, 107].flatMap((day) => rotateDates(list, 3, day));
    expect([...seen].sort()).toEqual([...list].sort());
  });

  it('still reaches every date when only every other day runs', () => {
    const list = dates.slice(0, 17);
    const seen = Array.from({ length: 6 }, (_, i) => 102 + i * 2).flatMap((day) => rotateDates(list, 3, day));
    expect(new Set(seen).size).toBe(17);
  });
});
