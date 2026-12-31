import { describe, expect, it } from 'vitest';
import { CITY_PHOTOS, cityPhotos, pickSlides } from '@/lib/city-photos';

const [a, b, c] = cityPhotos('Seoul');
const at = (step: number, over: Partial<Parameters<typeof pickSlides>[1]> = {}) =>
  pickSlides([a, b, c], { step, playing: true, loaded: [a.id, b.id, c.id], failed: [], ...over });

describe('city photos', () => {
  it('gives every city at least three different attractions and never reuses a photo', () => {
    for (const photos of Object.values(CITY_PHOTOS)) {
      expect(new Set(photos.map((p) => p.name)).size).toBeGreaterThanOrEqual(3);
    }
    const ids = Object.values(CITY_PHOTOS).flat().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('cycles through the photos and starts again', () => {
    expect([0, 1, 2, 3].map((step) => at(step).shown)).toEqual([a, b, c, a]);
  });

  it('loads one photo ahead while playing, and only the first when paused', () => {
    expect(at(0).load).toEqual([a, b]);
    expect(at(0, { playing: false }).load).toEqual([a]);
  });

  it('replaces a photo that failed, even when paused', () => {
    expect(at(0, { playing: false, failed: [a.id] })).toEqual({ load: [b], shown: b });
  });

  it('does not show a photo that is still loading', () => {
    expect(at(1, { loaded: [a.id] }).shown).toBe(a);
    expect(at(2, { loaded: [a.id, b.id] }).shown).toBe(b);
    expect(at(2, { loaded: [a.id, c.id] }).shown).toBe(c);
  });

  it('keeps the same photo up when paused', () => {
    for (const step of [0, 1, 2, 3, 4]) expect(at(step, { playing: false }).shown).toBe(at(step).shown);
  });

  it('shows nothing when a city has no photos or all of them failed', () => {
    expect(at(0, { failed: [a.id, b.id, c.id] }).shown).toBeUndefined();
    expect(pickSlides(cityPhotos('Nowhere'), { step: 2, playing: true, loaded: [], failed: [] }).shown).toBeUndefined();
  });
});
