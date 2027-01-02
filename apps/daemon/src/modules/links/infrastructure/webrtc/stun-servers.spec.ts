import { createSocket, type Socket } from 'node:dgram';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

import { afterEach, expect, it, vi } from 'vitest';

import { PortMapping } from '@murr/contracts/daemon/links';

import { readMappedAddress, StunServers } from './stun-servers.js';

const cancelled = vi.hoisted(() => vi.fn<() => void>());
vi.mock('node:dns/promises', () => ({
  Resolver: class {
    private stop: (() => void) | null = null;
    public async resolve4(host: string): Promise<string[]> {
      if (host === 'silent.test')
        return new Promise((_, reject) => {
          this.stop = () => reject(new Error('ECANCELLED'));
        });
      if (host === 'unknown.test') throw new Error('ENOTFOUND');
      if (host === 'late.test') await wait(300);
      return ['127.0.0.1'];
    }
    public cancel(): void {
      cancelled();
      this.stop?.();
    }
  },
}));

const sockets: Socket[] = [];
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.close();
});

const answerTo = (request: Buffer, port: number): Buffer => {
  const answer = Buffer.alloc(32);
  answer.writeUInt16BE(0x0101, 0);
  answer.writeUInt16BE(12, 2);
  request.copy(answer, 4, 4, 20);
  answer.writeUInt16BE(0x0020, 20);
  answer.writeUInt16BE(8, 22);
  answer.writeUInt8(1, 25);
  answer.writeUInt16BE(port ^ 0x2112, 26);
  answer.writeUInt32BE((0xcb007107 ^ 0x2112a442) >>> 0, 28);
  return answer;
};

/** `null` молчит. */
const startServer = async (port: number | null) => {
  const socket = createSocket('udp4');
  sockets.push(socket);
  let requests = 0;
  socket.on('message', (request, from) => {
    requests++;
    if (port) socket.send(answerTo(request, port), from.port, from.address);
  });
  socket.bind(0, '127.0.0.1');
  await once(socket, 'listening');
  return {
    address: `127.0.0.1:${socket.address().port}`,
    requests: () => requests,
  };
};

it('takes the server that answers', async () => {
  const silent = await startServer(null);
  const live = await startServer(7000);
  const stun = await new StunServers([silent.address, live.address]).find();

  expect(stun).toMatchObject({
    server: live.address,
    network: { hasExternalAddress: true, portMapping: PortMapping.Unknown },
  });
});

it.each([
  [7000, 7000, PortMapping.Stable],
  [7000, 7001, PortMapping.PerAddress],
])(
  'learns from two answers what NAT does: %i, %i',
  async (one, other, mapping) => {
    const servers = await Promise.all([startServer(one), startServer(other)]);
    const stun = await new StunServers(
      servers.map(({ address }) => address),
    ).find();
    expect(stun.network.portMapping).toBe(mapping);
  },
);

it('leaves alone a server whose name was found too late', async () => {
  const live = await startServer(7000);
  const late = await startServer(7000);
  const [, latePort] = late.address.split(':');

  const servers = [live.address, `late.test:${latePort}`];
  const stun = await new StunServers(servers).find();
  // Long enough for a repeated request: sending to a closed socket throws.
  await wait(700);

  expect(stun.server).toBe(live.address);
  expect(late.requests()).toBe(0);
});

it('goes on without STUN when DNS is silent', async () => {
  const startedAt = performance.now();
  const stun = await new StunServers(['silent.test:3478']).find();

  expect(performance.now() - startedAt).toBeLessThan(2_500);
  expect(stun).toMatchObject({
    server: null,
    network: { hasExternalAddress: false },
  });
  expect(cancelled).toHaveBeenCalled();
});

it('does not wait for the name of one server when another answers', async () => {
  const live = await startServer(7000);
  const startedAt = performance.now();
  const servers = ['silent.test:3478', 'unknown.test:3478', live.address];
  const stun = await new StunServers(servers).find();

  expect(stun.server).toBe(live.address);
  expect(performance.now() - startedAt).toBeLessThan(1_000);
});

it('asks again only when nobody has answered', async () => {
  const silent = await startServer(null);
  const unlucky = new StunServers([silent.address]);
  expect((await unlucky.find()).server).toBeNull();
  const asked = silent.requests();
  await unlucky.find();
  expect(silent.requests()).toBeGreaterThan(asked);

  const live = await startServer(7000);
  const lucky = new StunServers([live.address]);
  await lucky.find();
  await lucky.find();
  expect(live.requests()).toBe(1);
}, 10_000);

it('does not trip over a damaged answer', () => {
  for (let length = 0; length < 32; length++)
    expect(
      readMappedAddress(answerTo(Buffer.alloc(20), 1).subarray(0, length)),
    ).toBeNull();
});
