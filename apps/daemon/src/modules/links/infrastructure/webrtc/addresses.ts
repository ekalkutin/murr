import { BlockList } from 'node:net';

const LOOPBACK = new BlockList();
LOOPBACK.addSubnet('127.0.0.0', 8);
LOOPBACK.addAddress('::1', 'ipv6');

/** Из этого диапазона раздаёт адреса Tailscale, а мобильные сети — свой NAT. */
const SHARED = new BlockList();
SHARED.addSubnet('100.64.0.0', 10);

const PRIVATE = new BlockList();
for (const [network, prefix] of [
  ['10.0.0.0', 8],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['169.254.0.0', 16],
  ['192.0.0.0', 24],
  // Отсюда берут адрес для компьютера VPN вроде Clash.
  ['198.18.0.0', 15],
] as const)
  PRIVATE.addSubnet(network, prefix);
PRIVATE.addSubnet('fc00::', 7, 'ipv6');
PRIVATE.addSubnet('fe80::', 10, 'ipv6');

const isIn = (list: BlockList, address: string): boolean =>
  list.check(address, address.includes(':') ? 'ipv6' : 'ipv4');

export const isPublicAddress = (address: string): boolean =>
  ![LOOPBACK, SHARED, PRIVATE].some((list) => isIn(list, address));

/** Для журнала, сам адрес туда не пишем. */
export const describePath = (address: string): string => {
  if (isIn(LOOPBACK, address)) return 'on this computer';
  if (isIn(SHARED, address)) return 'over VPN';
  return isIn(PRIVATE, address)
    ? 'over the local network'
    : 'over the internet';
};
