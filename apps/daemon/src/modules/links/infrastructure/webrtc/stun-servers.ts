import { randomBytes } from 'node:crypto';
import { createSocket, type Socket } from 'node:dgram';
import { Resolver } from 'node:dns/promises';
import { once } from 'node:events';
import { isIPv4 } from 'node:net';

import {
  PortMapping,
  STUN_SERVERS,
  type MachineNetworkDto,
} from '@murr/contracts/daemon/links';

import { outgoingAddress } from '../../../../shared/outgoing-address.js';

import { isPublicAddress } from './addresses.js';

/** Вместе с поиском имён: без STUN связь внутри дома всё равно откроется. */
const TIMEOUT_MS = 2_000;
/** После него очередь следующего DNS-сервера, иначе первый занял бы всё время. */
const DNS_TIMEOUT_MS = 500;
const REPEAT_MS = 400;
/** Ответы других серверов показывают, какой у машины NAT. */
const MORE_ANSWERS_MS = 200;
const FRESH_MS = 30_000;
const MAGIC = 0x2112a442;
const XOR_MAPPED_ADDRESS = 0x0020;
const HEADER_BYTES = 20;

type Answer = Readonly<{
  /** IP-адрес и порт: имя уже нашли, второй раз искать не нужно. */
  server: string;
  mapped: string;
}>;

export type Stun = Readonly<{
  /** `null`, если никто не ответил. */
  server: string | null;
  network: Omit<MachineNetworkDto, 'udpPort'>;
}>;

/** Какой внешний адрес увидел сервер. Понимает только IPv4. */
export const readMappedAddress = (message: Buffer): string | null => {
  let offset = HEADER_BYTES;
  while (offset + 4 <= message.length) {
    const type = message.readUInt16BE(offset);
    const length = message.readUInt16BE(offset + 2);
    const isIPv4 =
      type === XOR_MAPPED_ADDRESS &&
      message.length >= offset + 12 &&
      message[offset + 5] === 1;
    if (isIPv4) {
      const port = message.readUInt16BE(offset + 6) ^ (MAGIC >>> 16);
      const address = (message.readUInt32BE(offset + 8) ^ MAGIC) >>> 0;
      const octets = [24, 16, 8, 0].map((shift) => (address >>> shift) & 255);
      return `${octets.join('.')}:${port}`;
    }
    offset += 4 + length + (-length & 3);
  }
  return null;
};

/**
 * Не `lookup()`: он занимает потоки Node, и при молчащем DNS их не осталось бы
 * для файлов.
 */
const findAddress = async (
  resolver: Resolver,
  host: string,
): Promise<string | null> => {
  if (isIPv4(host)) return host;
  const addresses = await resolver.resolve4(host).catch(() => []);
  return addresses[0] ?? null;
};

/** Без ответа ждёт, пока не закроют сокет. */
const ask = async (
  socket: Socket,
  resolver: Resolver,
  server: string,
  signal: AbortSignal,
): Promise<Answer | null> => {
  const [host, port] = server.split(':');
  const address = await findAddress(resolver, host!);
  // Имя могло найтись, когда ответ уже не нужен и сокет закрыт.
  if (!address || signal.aborted) return null;

  const transaction = randomBytes(12);
  const request = Buffer.alloc(HEADER_BYTES);
  request.writeUInt16BE(1);
  request.writeUInt32BE(MAGIC, 4);
  transaction.copy(request, 8);

  const { promise, resolve } = Promise.withResolvers<Answer | null>();
  const send = () => socket.send(request, Number(port), address, () => {});
  const onMessage = (message: Buffer) => {
    if (!message.subarray(8, HEADER_BYTES).equals(transaction)) return;
    const mapped = readMappedAddress(message);
    resolve(mapped ? { server: `${address}:${port}`, mapped } : null);
  };
  socket.on('message', onMessage);
  socket.once('close', () => resolve(null));
  // Если сокет не умеет отправлять, ошибка нужна здесь, а не в таймере.
  send();
  const repeat = setInterval(send, REPEAT_MS);
  return promise.finally(() => {
    clearInterval(repeat);
    socket.off('message', onMessage);
  });
};

const portMappingOf = (answers: readonly Answer[]): PortMapping => {
  if (answers.length < 2) return PortMapping.Unknown;
  return new Set(answers.map(({ mapped }) => mapped)).size === 1
    ? PortMapping.Stable
    : PortMapping.PerAddress;
};

/** Библиотека пробует один STUN-сервер, поэтому отвечающий выбираем сами. */
export class StunServers {
  private latest: (Stun & { address: string | null; at: number }) | null = null;

  constructor(
    private readonly servers: readonly string[] = process.env.MURR_STUN_SERVERS?.split(
      ',',
    ) ?? STUN_SERVERS,
  ) {}

  public async find(): Promise<Stun> {
    const address = await outgoingAddress();
    const { latest } = this;
    const isFresh =
      latest?.server &&
      latest.address === address &&
      performance.now() - latest.at < FRESH_MS;
    if (isFresh) return latest;

    const answers = await this.askAll();
    const stun = {
      server: answers[0]?.server ?? null,
      network: {
        hasExternalAddress: answers.length > 0,
        portMapping: portMappingOf(answers),
        isPublic: address !== null && isPublicAddress(address),
      },
    };
    this.latest = { ...stun, address, at: performance.now() };
    return stun;
  }

  private async askAll(): Promise<readonly Answer[]> {
    const asking = new AbortController();
    const { signal } = asking;
    const socket = createSocket({ type: 'udp4', signal });
    socket.setMaxListeners(0);
    socket.on('error', () => {});
    socket.bind(0);
    await once(socket, 'listening');

    const resolver = new Resolver({ timeout: DNS_TIMEOUT_MS, tries: 2 });
    signal.addEventListener('abort', () => resolver.cancel());

    const answers: Answer[] = [];
    const first = Promise.withResolvers<void>();
    const all = Promise.all(
      this.servers.map(async (server) => {
        const answer = await ask(socket, resolver, server, signal);
        if (!answer) return;
        answers.push(answer);
        first.resolve();
      }),
    );
    const limit = setTimeout(first.resolve, TIMEOUT_MS);
    await Promise.race([first.promise, all]);
    clearTimeout(limit);
    await Promise.race([
      all,
      new Promise((resolve) => setTimeout(resolve, MORE_ANSWERS_MS)),
    ]);
    asking.abort();
    return [...answers];
  }
}
