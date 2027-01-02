import { expect, it } from 'vitest';

import { fingerprintOf } from './dtls-binding.ts';

it('finds the fingerprint, however it is written', () => {
  expect(fingerprintOf('v=0\r\na=fingerprint:SHA-256 ab:cd\r\n')).toBe(
    'sha-256 AB:CD',
  );
});

it('takes a repeated fingerprint for one', () => {
  const line = 'a=fingerprint:sha-256 AB:CD\r\n';
  expect(fingerprintOf(line + line)).toBe('sha-256 AB:CD');
});

it.each(['v=0\r\n', 'a=fingerprint:sha-256 AB\na=fingerprint:sha-256 CD\n'])(
  'does not guess: %j',
  (sdp) => expect(() => fingerprintOf(sdp)).toThrow('exactly one'),
);
