import { isIPv4, isIPv6 } from 'node:net';

const MAPPED_PREFIX = '::ffff:';

const groupsOf = (address: string): string[] => {
  const [head = '', tail] = address.split('::');
  const split = (part: string) => (part ? part.split(':') : []);
  const start = split(head);
  if (tail === undefined) return start;

  const end = split(tail);
  const zeros = Array<string>(8 - start.length - end.length).fill('0');
  return [...start, ...zeros, ...end];
};

/**
 * Провайдер выдаёт клиенту целую сеть IPv6, поэтому отдельные адреса в ней
 * ограничивать бесполезно.
 */
export const networkOf = (address: string, ipv6Groups: 3 | 4): string => {
  const plain = address.toLowerCase().split('%')[0]!;
  const mapped = plain.startsWith(MAPPED_PREFIX)
    ? plain.slice(MAPPED_PREFIX.length)
    : plain;
  if (isIPv4(mapped) || !isIPv6(plain)) return mapped;

  return groupsOf(plain)
    .slice(0, ipv6Groups)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':');
};
