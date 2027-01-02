import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { watchPage } from './watch-page.ts';

const link = {
  check: vi.fn<() => void>(),
  changeNetwork: vi.fn<() => void>(),
  start: vi.fn<() => void>(),
  stop: vi.fn<() => void>(),
};
let page: EventTarget;
let network: EventTarget & { type?: string };
let stopWatching: () => void;

beforeEach(() => {
  vi.resetAllMocks();
  page = new EventTarget();
  network = Object.assign(new EventTarget(), { type: 'wifi' });
  vi.stubGlobal('window', page);
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), { visibilityState: 'visible' }),
  );
  vi.stubGlobal('navigator', { connection: network });
  stopWatching = watchPage(link);
});
afterEach(() => {
  stopWatching();
  vi.unstubAllGlobals();
});

it('tells about another network', () => {
  page.dispatchEvent(new Event('online'));
  expect(link.changeNetwork).toHaveBeenCalledTimes(1);

  network.type = 'cellular';
  network.dispatchEvent(new Event('change'));
  expect(link.changeNetwork).toHaveBeenCalledTimes(2);
});

it('does not take another speed for another network', () => {
  network.dispatchEvent(new Event('change'));
  page.dispatchEvent(new Event('focus'));
  expect(link.changeNetwork).not.toHaveBeenCalled();
  expect(link.check).toHaveBeenCalledTimes(2);
});
