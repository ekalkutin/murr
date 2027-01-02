import { expect, it } from 'vitest';

import { describePath, isPublicAddress } from './addresses.js';

it.each([
  ['203.0.113.7', true, 'over the internet'],
  ['2a00:1450::1', true, 'over the internet'],
  ['192.168.1.7', false, 'over the local network'],
  ['172.31.0.1', false, 'over the local network'],
  ['172.32.0.1', true, 'over the internet'],
  ['198.18.0.1', false, 'over the local network'],
  ['198.19.255.1', false, 'over the local network'],
  ['198.20.0.1', true, 'over the internet'],
  ['192.0.0.4', false, 'over the local network'],
  ['192.0.1.1', true, 'over the internet'],
  ['fd12::1', false, 'over the local network'],
  ['100.100.1.1', false, 'over VPN'],
  ['127.0.0.1', false, 'on this computer'],
  ['::1', false, 'on this computer'],
])('knows what %s is', (address, isPublic, path) => {
  expect(isPublicAddress(address)).toBe(isPublic);
  expect(describePath(address)).toBe(path);
});
