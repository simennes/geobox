import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { loadFeatures } from './map';

it('fetches a map again after a dropped connection or a server error', async () => {
  vi.useFakeTimers();
  const topology = readFileSync('node_modules/world-atlas/countries-110m.json', 'utf8');
  const fetchMock = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockResolvedValue(new Response(topology));
  vi.stubGlobal('fetch', fetchMock);
  try {
    const features = loadFeatures('worldCoarse');
    await vi.runAllTimersAsync();
    expect((await features).some((f) => f.id === 'no')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
