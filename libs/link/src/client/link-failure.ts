import {
  PortMapping,
  type MachineNetworkDto,
} from '@murr/contracts/daemon/links';

/** Why there is no link. Clients explain it in their own words. */
export const LinkProblem = {
  /** Also when the device itself is offline. */
  ServerUnreachable: 'server-unreachable',
  SignedOut: 'signed-out',
  MachineOffline: 'machine-offline',
  /** It was unpaired or belongs to another account. */
  MachineNotFound: 'machine-not-found',
  /** It is online, but silent. An older Murr does not know direct links. */
  MachineNotAnswering: 'machine-not-answering',
  /** Murr on the machine has to be updated. */
  MachineOutdated: 'machine-outdated',
  /** This app has to be updated or reloaded. */
  ClientOutdated: 'client-outdated',
  /** Too many tabs or attempts. */
  TooManyLinks: 'too-many-links',
  /** WebRTC does not work on the machine. */
  MachineUnable: 'machine-unable',
  ChatsUnavailable: 'chats-unavailable',
  NoDirectPath: 'no-direct-path',
  /** The path is there, but the channel closes before it can be used. */
  ChannelLost: 'channel-lost',
  /** Somebody else answers in place of the machine. Never ignore it. */
  MachineNotVerified: 'machine-not-verified',
  DeviceRefused: 'device-refused',
  BrowserUnsupported: 'browser-unsupported',
} as const;
export type LinkProblem = (typeof LinkProblem)[keyof typeof LinkProblem];

/** The most likely reason, the first one that fits. */
export const NoPathReason = {
  /** The user or the browser has forbidden access to the local network. */
  LocalNetworkDenied: 'local-network-denied',
  /** No STUN server has answered this device. */
  DeviceUdpBlocked: 'device-udp-blocked',
  MachineUdpBlocked: 'machine-udp-blocked',
  /** NAT with another port for every address. */
  DeviceNatStrict: 'device-nat-strict',
  MachineNatStrict: 'machine-nat-strict',
  /** Both sides know their addresses, but packets do not get through. */
  PacketsBlocked: 'packets-blocked',
} as const;
export type NoPathReason = (typeof NoPathReason)[keyof typeof NoPathReason];

export type LinkFailure =
  | { problem: Exclude<LinkProblem, typeof LinkProblem.NoDirectPath> }
  | { problem: typeof LinkProblem.NoDirectPath; reason: NoPathReason };

export class LinkFailed extends Error {
  readonly failure: LinkFailure;

  constructor(failure: LinkFailure | LinkFailure['problem'], cause?: unknown) {
    const full = (
      typeof failure === 'string' ? { problem: failure } : failure
    ) as LinkFailure;
    super('reason' in full ? `${full.problem}: ${full.reason}` : full.problem, {
      cause,
    });
    this.failure = full;
  }
}

export type DeviceNetwork = MachineNetworkDto &
  Readonly<{ isLocalNetworkDenied: boolean }>;

export const explainNoPath = (
  device: DeviceNetwork,
  machine: MachineNetworkDto,
): NoPathReason => {
  if (device.isLocalNetworkDenied) return NoPathReason.LocalNetworkDenied;
  if (!device.hasExternalAddress) return NoPathReason.DeviceUdpBlocked;
  if (!machine.hasExternalAddress) return NoPathReason.MachineUdpBlocked;
  if (device.portMapping === PortMapping.PerAddress)
    return NoPathReason.DeviceNatStrict;
  if (machine.portMapping === PortMapping.PerAddress)
    return NoPathReason.MachineNatStrict;
  return NoPathReason.PacketsBlocked;
};
