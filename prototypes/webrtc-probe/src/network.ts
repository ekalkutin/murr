import { randomBytes } from 'node:crypto';
import { createSocket, type Socket } from 'node:dgram';
import { lookup } from 'node:dns/promises';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';

import type { Egress } from './shared.ts';

const STUN_TIMEOUT_MS = 2000;
const FRESH_MS = 5000;
const STUN_MAGIC = 0x2112a442;
const STUN_XOR_MAPPED_ADDRESS = 0x0020;
// Any public address works: connecting a UDP socket sends nothing.
const PUBLIC_ADDRESS = '1.1.1.1';

export type StunResult = {
  server: string;
  mapped?: string;
  error?: string;
};

export type HomeNetwork = {
  address?: string;
  /** In the form `192.168.1.0/24`. */
  subnet?: string;
  interfaceName?: string;
  isAmbiguous: boolean;
};

export type NetworkFacts = {
  home: HomeNetwork;
  egress: Egress;
  /** Local address from which packets leave to the internet. */
  source?: string;
  /** Whether packets to the home network bypass VPN. */
  isHomeDirect: boolean;
  /** Address that STUN servers see, without the port. */
  external?: string;
  stun: StunResult[];
  mapping: 'same-port' | 'port-per-server' | 'unknown';
};

const isPrivate = (address: string) =>
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address);

// NetBird and Tailscale give machines addresses from 100.64.0.0/10.
export const isVpnAddress = (address: string) => {
  const [first, second] = address.split('.').map(Number);
  return first === 100 && second! >= 64 && second! < 128;
};

type LocalAddress = {
  interfaceName: string;
  address: string;
  subnet: string;
  isVirtual: boolean;
};

const subnetOf = (cidr: string) => {
  const [address, length] = cidr.split('/');
  const bits = Number(length);
  const octets = address!.split('.').map((octet, index) => {
    const own = Math.min(8, Math.max(0, bits - index * 8));
    return Number(octet) & (256 - 2 ** (8 - own));
  });
  return `${octets.join('.')}/${bits}`;
};

// In the mirrored mode of WSL all interfaces are called `eth*`, but VPN adapters
// have no address of their own and get one from Hyper-V.
const VIRTUAL_NAME = /^(tun|tap|wg|ppp|tailscale|zt|wt|nb|utun)/;
const VIRTUAL_MAC = /^(00:15:5d|00:ff|00:00:00:00:00:00)/;

const localAddresses = (): LocalAddress[] =>
  Object.entries(networkInterfaces())
    .filter(([name]) => !/^(lo|docker|br-|veth|virbr)/.test(name))
    .flatMap(([interfaceName, addresses]) =>
      (addresses ?? [])
        .filter(
          ({ family, address }) => family === 'IPv4' && isPrivate(address),
        )
        .map(({ address, cidr, mac }) => ({
          interfaceName,
          address,
          subnet: subnetOf(cidr ?? `${address}/32`),
          isVirtual: VIRTUAL_NAME.test(interfaceName) || VIRTUAL_MAC.test(mac),
        })),
    );

/** Interfaces with a default route through a gateway, the preferred one first. */
const gatewayInterfaces = async () => {
  const table = await readFile('/proc/net/route', 'utf8').catch(() => '');
  return table
    .split('\n')
    .slice(1)
    .map((line) => line.trim().split(/\s+/))
    .filter(
      ([, destination, gateway, , , , , mask]) =>
        destination === '00000000' &&
        mask === '00000000' &&
        gateway !== '00000000',
    )
    .toSorted((a, b) => Number(a[6]) - Number(b[6]))
    .map(([name]) => name!);
};

/** VPN often adds private networks of its own, so the first one may be wrong. */
export const findHomeNetwork = async (host?: string): Promise<HomeNetwork> => {
  const all = localAddresses();
  if (host) {
    const own = all.find(({ address }) => address === host);
    return { ...own, address: host, isAmbiguous: !own };
  }
  const physical = all.filter(({ isVirtual }) => !isVirtual);
  const known = physical.length > 0 ? physical : all;
  const gateways = await gatewayInterfaces();
  const routed = gateways.flatMap((name) =>
    known.filter(({ interfaceName }) => interfaceName === name),
  );
  const candidates = routed.length > 0 ? routed : known;
  return {
    ...candidates[0],
    isAmbiguous: new Set(candidates.map(({ subnet }) => subnet)).size > 1,
  };
};

const interfaceOf = (address: string) =>
  Object.entries(networkInterfaces()).find(([, addresses]) =>
    addresses?.some((own) => own.address === address),
  )?.[0];

/** Which way the system sends packets to this address. */
export const findRoute = async (address: string, home: HomeNetwork) => {
  const source = await sourceAddressFor(address);
  const find = (): Egress => {
    if (!source) return 'unknown';
    if (isVpnAddress(source) || isVpnAddress(address)) return 'vpn';
    if (home.isAmbiguous || !home.interfaceName) return 'unknown';
    return interfaceOf(source) === home.interfaceName ? 'home' : 'vpn';
  };
  return { source, egress: find() };
};

const findInternetRoute = (home: HomeNetwork) =>
  findRoute(PUBLIC_ADDRESS, home);

const isHomeDirect = async (home: HomeNetwork) => {
  if (!home.subnet) return true;
  // Any neighbour will do, this sends nothing.
  const [network] = home.subnet.split('/');
  const neighbour = network!.replace(/\d+$/, (last) =>
    String(Number(last) + 1),
  );
  const { egress } = await findRoute(neighbour, home);
  return egress !== 'vpn';
};

/** The local address from which the system would send packets to this one. */
export const sourceAddressFor = (address: string) =>
  new Promise<string | undefined>((resolve) => {
    const socket = createSocket(address.includes(':') ? 'udp6' : 'udp4');
    const finish = (source?: string) => {
      socket.close();
      resolve(source);
    };
    socket.once('error', () => finish());
    socket.connect(9, address, () => finish(socket.address().address));
  });

const readMappedAddress = (message: Buffer) => {
  let offset = 20;
  while (offset + 4 <= message.length) {
    const type = message.readUInt16BE(offset);
    const length = message.readUInt16BE(offset + 2);
    if (type === STUN_XOR_MAPPED_ADDRESS && message[offset + 5] === 1) {
      const port = message.readUInt16BE(offset + 6) ^ (STUN_MAGIC >>> 16);
      const address = (message.readUInt32BE(offset + 8) ^ STUN_MAGIC) >>> 0;
      const octets = [24, 16, 8, 0].map((shift) => (address >>> shift) & 255);
      return `${octets.join('.')}:${port}`;
    }
    offset += 4 + length + (-length & 3);
  }
};

const askStun = async (socket: Socket, server: string): Promise<StunResult> => {
  const [host, port = '3478'] = server.split(':');
  const request = Buffer.alloc(20);
  request.writeUInt16BE(1);
  request.writeUInt32BE(STUN_MAGIC, 4);
  const transaction = randomBytes(12);
  transaction.copy(request, 8);

  let address: string;
  try {
    ({ address } = await lookup(host!, 4));
  } catch {
    return { server, error: 'имя не найдено' };
  }

  return new Promise((resolve) => {
    const finish = (result: Omit<StunResult, 'server'>) => {
      clearTimeout(timer);
      clearInterval(repeat);
      socket.off('message', onMessage);
      resolve({ server, ...result });
    };
    const onMessage = (message: Buffer) => {
      if (!message.subarray(8, 20).equals(transaction)) return;
      const mapped = readMappedAddress(message);
      finish(mapped ? { mapped } : { error: 'непонятный ответ' });
    };
    const send = () =>
      socket.send(request, Number(port), address, () => undefined);
    const timer = setTimeout(
      () => finish({ error: 'не отвечает' }),
      STUN_TIMEOUT_MS,
    );
    const repeat = setInterval(send, STUN_TIMEOUT_MS / 4);
    socket.on('message', onMessage);
    send();
  });
};

/** Asks every server from one socket, so the answers also show how NAT maps it. */
const probeStun = async (servers: string[]) => {
  const socket = createSocket('udp4');
  socket.setMaxListeners(0);
  await new Promise<void>((resolve) => socket.bind(0, resolve));
  const results = await Promise.all(
    servers.map((server) => askStun(socket, server)),
  );
  socket.close();
  return results;
};

const inspectNetwork = async (
  stunServers: string[],
  host?: string,
): Promise<NetworkFacts> => {
  const home = await findHomeNetwork(host);
  const [stun, route, isDirect] = await Promise.all([
    probeStun(stunServers),
    findInternetRoute(home),
    isHomeDirect(home),
  ]);
  const mapped = stun.flatMap(({ mapped }) => mapped ?? []);
  return {
    home,
    ...route,
    isHomeDirect: isDirect,
    external: mapped[0]?.split(':')[0],
    stun,
    mapping:
      mapped.length < 2
        ? 'unknown'
        : new Set(mapped).size === 1
          ? 'same-port'
          : 'port-per-server',
  };
};

/** VPN and STUN servers may change while the probe runs. */
export const watchNetwork = async (stunServers: string[], host?: string) => {
  let inspectedAt = Date.now();
  let latest = await inspectNetwork(stunServers, host);

  const inspect = async () => {
    latest = await inspectNetwork(stunServers, host);
    inspectedAt = Date.now();
    return latest;
  };
  /** Cheap: sends nothing. */
  const currentRoute = () => findInternetRoute(latest.home);
  const hasMoved = async () => (await currentRoute()).source !== latest.source;

  return {
    latest: () => latest,
    inspect,
    currentRoute,
    refresh: async () =>
      Date.now() - inspectedAt > FRESH_MS || (await hasMoved())
        ? inspect()
        : latest,
  };
};

export type NetworkWatch = Awaited<ReturnType<typeof watchNetwork>>;

const MDNS_ADDRESS = '224.0.0.251';
const MDNS_PORT = 5353;
const MDNS_TIMEOUT_MS = 3000;
const DNS_TYPE_A = 1;

const encodeName = (name: string) =>
  Buffer.concat([
    ...name.split('.').map((label) => {
      const bytes = Buffer.from(label);
      return Buffer.concat([Buffer.of(bytes.length), bytes]);
    }),
    Buffer.of(0),
  ]);

/**
 * Asks the local network for the `.local` name that the browser puts in place
 * of its address. The system resolver does not do it without Avahi.
 */
export const resolveMdns = (name: string, lanAddress: string) =>
  new Promise<string | undefined>((resolve) => {
    const socket = createSocket({ type: 'udp4', reuseAddr: true });
    const encoded = encodeName(name);
    const header = Buffer.alloc(12);
    header.writeUInt16BE(1, 4);
    const question = Buffer.from([0, DNS_TYPE_A, 0, 1]);
    const query = Buffer.concat([header, encoded, question]);

    const finish = (address?: string) => {
      clearTimeout(timer);
      clearInterval(repeat);
      socket.close();
      resolve(address);
    };
    const send = () =>
      socket.send(query, MDNS_PORT, MDNS_ADDRESS, () => undefined);
    const timer = setTimeout(finish, MDNS_TIMEOUT_MS);
    let repeat: NodeJS.Timeout | undefined;

    socket.once('error', () => finish());
    socket.on('message', (message) => {
      // An answer to one name: the name, type, class, lifetime, length, address.
      const record = message.indexOf(encoded) + encoded.length;
      const isAnswer =
        message.length >= 12 &&
        message.readUInt16BE(6) > 0 &&
        record >= encoded.length &&
        message.length >= record + 14 &&
        message.readUInt16BE(record) === DNS_TYPE_A &&
        message.readUInt16BE(record + 8) === 4;
      if (isAnswer)
        finish(message.subarray(record + 10, record + 14).join('.'));
    });
    socket.bind(MDNS_PORT, () => {
      socket.addMembership(MDNS_ADDRESS, lanAddress);
      socket.setMulticastInterface(lanAddress);
      send();
      repeat = setInterval(send, MDNS_TIMEOUT_MS / 3);
    });
  });
