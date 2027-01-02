import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { LatestVersions } from './latest-versions.js';

const request = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  request.mockReset();
  vi.stubGlobal('fetch', request);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('asks once an hour and survives the loss of the network', async () => {
  const versions = new LatestVersions('https://npm.test');
  request.mockRejectedValueOnce(new Error('offline'));
  expect(await versions.find('cli')).toBeNull();

  request.mockResolvedValueOnce(Response.json({ version: '1.0.0' }));
  expect(await versions.find('cli')).toBe('1.0.0');
  expect(await versions.find('cli')).toBe('1.0.0');
  expect(request).toHaveBeenCalledTimes(2);

  vi.advanceTimersByTime(60 * 60_000);
  request.mockRejectedValueOnce(new Error('offline'));
  expect(await versions.find('cli')).toBe('1.0.0');

  request.mockResolvedValueOnce(Response.json({ version: '1.1.0' }));
  expect(await versions.find('cli')).toBe('1.1.0');
});
