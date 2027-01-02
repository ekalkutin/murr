import { expect, it } from 'vitest';

import { PortMapping } from '@murr/contracts/daemon/links';

import { isSameNetwork, portMappingOf } from './device-network.ts';
import { explainNoPath, NoPathReason } from './link-failure.ts';

const open = {
  hasExternalAddress: true,
  portMapping: PortMapping.Stable,
  isLocalNetworkDenied: false,
  isSameNetwork: false,
  isPublic: false,
  udpPort: null,
};
const silent = { hasExternalAddress: false, portMapping: PortMapping.Unknown };
const strict = { portMapping: PortMapping.PerAddress };

it.each([
  [
    { isLocalNetworkDenied: true, isSameNetwork: true, ...strict },
    strict,
    NoPathReason.LocalNetworkDenied,
  ],
  // The permission would not help: they are in different networks.
  [{ isLocalNetworkDenied: true, ...strict }, {}, NoPathReason.DeviceNatStrict],
  [
    { isLocalNetworkDenied: true, ...silent },
    {},
    NoPathReason.DeviceUdpBlocked,
  ],
  [{ isSameNetwork: true }, {}, NoPathReason.PacketsBlocked],
  [silent, silent, NoPathReason.DeviceUdpBlocked],
  [{}, silent, NoPathReason.MachineUdpBlocked],
  [{}, { ...silent, isPublic: true }, NoPathReason.MachineFirewall],
  [strict, { isPublic: true }, NoPathReason.MachineFirewall],
  [strict, strict, NoPathReason.DeviceNatStrict],
  [{}, strict, NoPathReason.MachineNatStrict],
  [{}, {}, NoPathReason.PacketsBlocked],
])('explains %j and %j as %s', (device, machine, reason) => {
  expect(explainNoPath({ ...open, ...device }, { ...open, ...machine })).toBe(
    reason,
  );
});

const host = (port: number) =>
  `a=candidate:1 1 udp 2113937151 a1b2.local ${port} typ host generation 0`;
const external = (port: number) =>
  `a=candidate:2 1 udp 1677729535 203.0.113.7 ${port} typ srflx raddr 0.0.0.0 rport 0`;

it.each([
  [[host(1)], PortMapping.Unknown],
  [[host(1), external(5)], PortMapping.Stable],
  [[host(1), external(5), external(6)], PortMapping.PerAddress],
  [[host(1), host(2), external(5), external(6)], PortMapping.Stable],
  [
    [host(1), host(2), external(5), external(6), external(7)],
    PortMapping.PerAddress,
  ],
])('reads what NAT does from the addresses %#', (lines, mapping) => {
  expect(portMappingOf(lines.join('\r\n'))).toBe(mapping);
});

it('knows one network by its external address', () => {
  const other = external(9).replace('203.0.113.7', '198.51.100.9');
  expect(isSameNetwork(external(5), external(6))).toBe(true);
  expect(isSameNetwork(external(5), other)).toBe(false);
  expect(isSameNetwork(host(5), host(5))).toBe(false);
});
