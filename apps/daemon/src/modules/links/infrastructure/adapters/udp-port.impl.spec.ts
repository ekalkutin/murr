import { createSocket } from 'node:dgram';
import { once } from 'node:events';

import { expect, it } from 'vitest';

import { UdpPortImpl } from './udp-port.impl.js';

it.each(['0.0.0.0', '127.0.0.1'])(
  'finds out that a program has taken the port on %s',
  async (host) => {
    const other = createSocket('udp4');
    other.bind(0, host);
    await once(other, 'listening');
    const { port } = other.address();
    const udpPort = new UdpPortImpl('/nowhere');

    expect(await udpPort.isFree(port)).toBe(false);
    other.close();
    await once(other, 'close');
    expect(await udpPort.isFree(port)).toBe(true);
    // Сама проверка порт не держит.
    expect(await udpPort.isFree(port)).toBe(true);
  },
);
