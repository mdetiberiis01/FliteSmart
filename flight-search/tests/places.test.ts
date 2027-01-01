import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { resolveDestination } from '@/lib/geo/resolve-destination';
import { findPlace, searchPlaces } from '@/lib/geo/places';
import { resolveRegionAirports } from '@/lib/geo/region-map';
import { airportFor, isStayPlace } from '@/lib/search/stay-place';

describe('airport codes that appear inside a region name', () => {
  it.each(['RIC', 'CAN'])('%s is searched as an airport', async (code) => {
    expect(await resolveDestination(code)).toEqual([code]);
    expect(resolveRegionAirports(code)).toBeNull();
  });

  it('still finds regions by name', async () => {
    expect(await resolveDestination('Latin America')).toContain('MEX');
    expect(await resolveDestination('Europe')).toContain('LHR');
  });
});

describe('place suggestions', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); })));
  afterEach(() => vi.unstubAllGlobals());

  const first = async (q: string) => {
    const { GET } = await import('@/app/api/autocomplete/route');
    const [top] = await (await GET(new NextRequest(`http://x/api/autocomplete?type=destination&q=${encodeURIComponent(q)}`))).json();
    return top.iataCode || top.name;
  };

  it('put the best match first, because leaving the field picks it', async () => {
    expect(await first('ric')).toBe('RIC');
    expect(await first('London')).toBe('LHR');
    expect(await first('america')).toBe('Latin America');
    expect(await first('eur')).toBe('Europe');
  });
});

describe('places to stay', () => {
  it.each([
    ['lond', 'London, United Kingdom'],
    ['par', 'Paris, France'],
    ['new york', 'New York, New York, United States'],
    ['nyc', 'New York, New York, United States'],
    ['Positano', 'Positano, Italy'],
    ['santorini', 'Santorini, Greece'],
    ['st moritz', 'St. Moritz, Switzerland'],
    ['Zurich', 'Zürich, Switzerland'],
    ['Firenze', 'Florence, Italy'],
    ['Richmond, VA', 'Richmond, Virginia, United States'],
    ['london uk', 'London, United Kingdom'],
    ['Florence, Tuscany', 'Florence, Italy'],
    ['vancouver bc', 'Vancouver, British Columbia, Canada'],
    ['newcastle australia', 'Newcastle, New South Wales, Australia'],
    ['new york city', 'New York, New York, United States'],
    ['queenstown', 'Queenstown, New Zealand'],
    ['toledo', 'Toledo, Spain'],
    ['roma', 'Rome, Italy'],
    ['goa', 'Goa, India'],
    ['uk', 'United Kingdom'],
    ['koh samui', 'Ko Samui, Thailand'],
  ])('%s suggests %s first', (typed, expected) => {
    const [top] = searchPlaces(typed);
    expect(top.label).toBe(expected);
    expect(findPlace(expected)).toEqual(top);
  });

  it('never suggest an airport', async () => {
    const { GET } = await import('@/app/api/autocomplete/route');
    const ask = async (q: string) => (await GET(new NextRequest(`http://x/api/autocomplete?type=stay&q=${q}`))).json();
    expect(await ask('JFK')).toEqual([]);
    expect((await ask('london')).every((p: { iataCode: string }) => !p.iataCode)).toBe(true);
    expect((await ask('europe'))[0]).toMatchObject({ name: 'Europe', category: 'region' });
    expect((await ask('la'))[0].name).toBe('Los Angeles, California, United States');
  });

  it('become an airport for flights only when the city has its own', async () => {
    const { GET } = await import('@/app/api/autocomplete/route');
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.startsWith('/api/')) return GET(new NextRequest(`http://x${url}`));
      throw new Error('offline');
    }));
    expect(await airportFor('London, United Kingdom')).toEqual({ value: 'LHR', label: 'London (LHR)' });
    expect(await airportFor('Zürich, Switzerland')).toMatchObject({ value: 'ZRH' });
    expect(await airportFor('Positano, Italy')).toBeNull();
    expect(await airportFor('Portland, Maine, United States')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('are told apart from airports and regions', () => {
    expect(['LHR', 'anywhere', 'Southeast Asia', ''].some(isStayPlace)).toBe(false);
    expect(isStayPlace('Cape Town, South Africa')).toBe(true);
  });
});
