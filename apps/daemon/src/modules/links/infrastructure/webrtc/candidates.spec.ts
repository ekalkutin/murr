import { expect, it } from 'vitest';

import {
  isHidden,
  parseCandidates,
  withLoopback,
  withoutCandidates,
} from './candidates.js';

const HIDDEN = '2c0b1f3e-6f0a-4b61-9a53-5f0a3c2d1e00.local';
const candidate = (address: string, rest = 'typ host', protocol = 'udp') =>
  `a=candidate:1 1 ${protocol} 2113937151 ${address} 5000 ${rest}`;

it('reads addresses and hidden names', () => {
  const sdp = [
    'v=0',
    candidate('192.168.1.5'),
    candidate(HIDDEN),
    candidate('203.0.113.7', 'typ srflx raddr 0.0.0.0 rport 0'),
    candidate('fd00::1'),
    'a=end-of-candidates',
  ].join('\r\n');

  const found = parseCandidates(sdp);
  expect(found.map(({ address }) => address)).toEqual([
    '192.168.1.5',
    HIDDEN,
    '203.0.113.7',
    'fd00::1',
  ]);
  expect(found.filter(isHidden)).toHaveLength(1);
});

it.each([
  ['a name from DNS', candidate('router.example.com')],
  ['a made-up local name', candidate('printer.local')],
  ['TCP', candidate('192.168.1.5', 'typ host', 'tcp')],
  ['a relay', candidate('192.168.1.5', 'typ relay')],
])('does not go to %s', (_, line) => {
  expect(parseCandidates(line)).toEqual([]);
});

it('takes only a few addresses from one offer', () => {
  const lines = Array.from({ length: 500 }, (_, index) =>
    candidate(`10.0.${index >> 8}.${index & 255}`),
  );
  expect(parseCandidates(lines.join('\n'))).toHaveLength(20);
});

it('removes addresses and keeps the rest', () => {
  expect(
    withoutCandidates(
      `v=0\r\n${candidate('10.0.0.1')}\r\na=end-of-candidates\r\na=mid:0\r\n`,
    ),
  ).toBe('v=0\r\na=mid:0\r\n');
});

it.each(['', '\r\n', '\n', '\u2028x', '\rx'])(
  'hands no name from the last line over to the library: %j',
  (end) => {
    const line = candidate('leak.attacker.example');
    expect(withoutCandidates(`v=0\r\n${line}${end}`)).not.toContain('leak');
    expect(
      withoutCandidates(`v=0\r\n ${line.toUpperCase()}${end}`),
    ).not.toContain('LEAK');
  },
);

it('adds the address of this computer with the same port', () => {
  const sdp = `v=0\r\na=candidate:1 1 UDP 2122317823 172.20.1.2 40123 typ host\r\n`;
  expect(withLoopback(sdp)).toContain(' 127.0.0.1 40123 typ host');
  expect(withLoopback('v=0\r\n')).toBe('v=0\r\n');
});
