import { expect, it } from 'vitest';

import { readMdnsAnswer } from './mdns.js';

const NAME = '2c0b1f3e-6f0a-4b61-9a53-5f0a3c2d1e00.local';

const answer = (name: string, address: readonly number[], count = 1) => {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(count, 6);
  const labels = name
    .split('.')
    .flatMap((label) => [label.length, ...Buffer.from(label)]);
  return Buffer.concat([
    header,
    Buffer.from([...labels, 0, 0, 1, 0x80, 1, 0, 0, 0, 120, 0, 4, ...address]),
  ]);
};

it('reads the address from the answer', () => {
  expect(readMdnsAnswer(answer(NAME, [192, 168, 1, 7]), NAME)).toBe(
    '192.168.1.7',
  );
});

it('ignores questions, other names and damaged packets', () => {
  const good = answer(NAME, [192, 168, 1, 7]);
  expect(readMdnsAnswer(answer(NAME, [1, 2, 3, 4], 0), NAME)).toBeNull();
  expect(readMdnsAnswer(answer('other.local', [1, 2, 3, 4]), NAME)).toBeNull();
  for (let length = 0; length < good.length; length++)
    expect(readMdnsAnswer(good.subarray(0, length), NAME)).toBeNull();
});
