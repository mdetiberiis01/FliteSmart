import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { resolveDestination } from '@/lib/geo/resolve-destination';
import { resolveRegionAirports } from '@/lib/geo/region-map';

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
