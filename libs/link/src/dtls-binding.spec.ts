import { expect, it } from 'vitest';

import { fingerprintOf } from './dtls-binding.ts';

it('finds the fingerprint, however it is written', () => {
  expect(fingerprintOf('v=0\r\na=fingerprint:SHA-256 ab:cd\r\n')).toBe(
    'sha-256 AB:CD',
  );
});

const line = 'a=fingerprint:sha-256 AB:CD';

it.each([
  ['none', 'v=0\r\n'],
  ['two', `${line}\n${line.replace('AB', 'EF')}\n`],
  ['a repeated one', `${line}\r\n${line}\r\n`],
  // Firefox takes these, so it would trust a key that Murr has not seen.
  ['one with two spaces', `${line}\r\na=fingerprint:sha-256  EF:AB\r\n`],
  ['one with a tab', `${line}\r\na=fingerprint:sha-256\tEF:AB\r\n`],
  ['one in capitals', `${line}\r\nA=FINGERPRINT:sha-256 EF:AB\r\n`],
  ['one after a lone CR', `${line}\ra=fingerprint:sha-256 EF:AB\r\n`],
  ['one with a tail', `${line} EF:AB\r\n`],
  ['only a strange one', 'a=fingerprint:sha-256  AB:CD\r\n'],
])('does not guess: %s', (_, sdp) => {
  expect(() => fingerprintOf(sdp)).toThrow('exactly one');
});
