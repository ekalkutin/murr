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
  /** WebRTC does not work on the machine, or has crashed there repeatedly. */
  MachineUnable: 'machine-unable',
  /** Another program on the machine has taken the port for links. */
  MachineUdpPortBusy: 'machine-udp-port-busy',
  ChatsUnavailable: 'chats-unavailable',
  NoDirectPath: 'no-direct-path',
  /** The path is there, but the channel closes before it can be used. */
  ChannelLost: 'channel-lost',
  /** Somebody else answers in place of the machine. Never ignore it. */
  MachineNotVerified: 'machine-not-verified',
  DeviceRefused: 'device-refused',
  /** It has no WebRTC, or the page has come without HTTPS. */
  BrowserUnsupported: 'browser-unsupported',
  /** It cannot check the signature of a machine. */
  BrowserOutdated: 'browser-outdated',
} as const;
export type LinkProblem = (typeof LinkProblem)[keyof typeof LinkProblem];

/** The most likely reason, the first one that fits. */
export const NoPathReason = {
  /**
   * Both are in one network, but the user or the browser has forbidden access to
   * it.
   */
  LocalNetworkDenied: 'local-network-denied',
  /** No STUN server has answered this device. */
  DeviceUdpBlocked: 'device-udp-blocked',
  /** The machine has a public address, and its firewall lets no packets in. */
  MachineFirewall: 'machine-firewall',
  MachineUdpBlocked: 'machine-udp-blocked',
  /** NAT with another port for every address. */
  DeviceNatStrict: 'device-nat-strict',
  MachineNatStrict: 'machine-nat-strict',
  /**
   * Both sides know their addresses, but packets do not get through. NAT may be
   * strict here too: with an answer of one STUN server nobody can tell.
   */
  PacketsBlocked: 'packets-blocked',
} as const;
export type NoPathReason = (typeof NoPathReason)[keyof typeof NoPathReason];

/** Says everything by itself. */
export type PlainProblem = Exclude<
  LinkProblem,
  typeof LinkProblem.NoDirectPath | typeof LinkProblem.MachineUdpPortBusy
>;

export type LinkFailure =
  | { problem: PlainProblem }
  | {
      problem: typeof LinkProblem.MachineUdpPortBusy;
      machineUdpPort: number;
    }
  | {
      problem: typeof LinkProblem.NoDirectPath;
      reason: NoPathReason;
      /** What has to be open on the machine, or `null` if it is any port. */
      machineUdpPort: number | null;
      /**
       * It may be in the way besides the reason: behind a VPN two sides of one
       * network do not know that they are close.
       */
      isLocalNetworkDenied: boolean;
    };

export class LinkFailed extends Error {
  readonly failure: LinkFailure;

  constructor(failure: LinkFailure | PlainProblem, cause?: unknown) {
    const full = (
      typeof failure === 'string' ? { problem: failure } : failure
    ) as LinkFailure;
    super('reason' in full ? `${full.problem}: ${full.reason}` : full.problem, {
      cause,
    });
    this.failure = full;
  }
}

export type DeviceNetwork = Pick<
  MachineNetworkDto,
  'hasExternalAddress' | 'portMapping'
> &
  Readonly<{
    isLocalNetworkDenied: boolean;
    /** The machine has the same external address. */
    isSameNetwork: boolean;
  }>;

export const explainNoPath = (
  device: DeviceNetwork,
  machine: MachineNetworkDto,
): NoPathReason => {
  if (device.isLocalNetworkDenied && device.isSameNetwork)
    return NoPathReason.LocalNetworkDenied;
  if (!device.hasExternalAddress) return NoPathReason.DeviceUdpBlocked;
  if (machine.isPublic) return NoPathReason.MachineFirewall;
  if (!machine.hasExternalAddress) return NoPathReason.MachineUdpBlocked;
  if (device.portMapping === PortMapping.PerAddress)
    return NoPathReason.DeviceNatStrict;
  if (machine.portMapping === PortMapping.PerAddress)
    return NoPathReason.MachineNatStrict;
  return NoPathReason.PacketsBlocked;
};
