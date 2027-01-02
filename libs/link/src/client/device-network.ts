import { PortMapping } from '@murr/contracts/daemon/links';

import type { DeviceNetwork } from './link-failure.ts';

/** Names of the permission in different versions of Chrome. */
const PERMISSIONS = [
  'local-network-access',
  'local-network',
  'loopback-network',
];

const isLocalNetworkDenied = async (): Promise<boolean> => {
  const states = await Promise.all(
    PERMISSIONS.map((name) =>
      navigator.permissions
        .query({ name: name as PermissionName })
        .then(({ state }) => state)
        .catch(() => null),
    ),
  );
  return states.includes('denied');
};

type Candidate = Readonly<{ address: string; port: string; type: string }>;

const parseCandidates = (sdp: string): Candidate[] =>
  [
    ...sdp.matchAll(
      /^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gim,
    ),
  ].map(([, address, port, type]) => ({
    address: address!,
    port: port!,
    type: type!,
  }));

/**
 * Every local address gets one external port for all STUN servers, unless NAT
 * picks another port for each of them. Then there are more ports than addresses.
 */
export const portMappingOf = (sdp: string): PortMapping => {
  const candidates = parseCandidates(sdp).filter(
    ({ address }) => !address.includes(':'),
  );
  const external = candidates.filter(({ type }) => type === 'srflx');
  if (external.length === 0) return PortMapping.Unknown;
  const ports = new Set(
    external.map(({ address, port }) => `${address} ${port}`),
  );
  const localCount = candidates.length - external.length;
  return ports.size > Math.max(localCount, 1)
    ? PortMapping.PerAddress
    : PortMapping.Stable;
};

const externalAddressesOf = (sdp: string): string[] =>
  parseCandidates(sdp)
    .filter(({ type }) => type === 'srflx')
    .map(({ address }) => address);

export const isSameNetwork = (sdp: string, otherSdp: string): boolean => {
  const others = externalAddressesOf(otherSdp);
  return externalAddressesOf(sdp).some((address) => others.includes(address));
};

export const inspectDevice = async (
  sdp: string,
  machineSdp: string,
): Promise<DeviceNetwork> => ({
  hasExternalAddress: externalAddressesOf(sdp).length > 0,
  portMapping: portMappingOf(sdp),
  isSameNetwork: isSameNetwork(sdp, machineSdp),
  isLocalNetworkDenied: await isLocalNetworkDenied(),
});
