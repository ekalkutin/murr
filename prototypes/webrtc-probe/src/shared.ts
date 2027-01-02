/** Everything both the page and the machine use. Runs in the browser as is. */

export type Mode = 'computer' | 'wifi' | 'mobile';

export type CandidateType = 'host' | 'srflx' | 'prflx' | 'relay';

export const FAILURES = [
  'no-webrtc',
  'signalling',
  'no-candidates',
  'no-external-address',
  'machine-no-external-address',
  'still-home',
  'page-hidden',
  'checks-failed',
  'handshake-failed',
  'channel-closed',
  'unknown',
] as const;

export type Failure = (typeof FAILURES)[number];

/** Where the packets of the machine leave to the internet. */
export type Egress = 'home' | 'vpn' | 'unknown';

export type PathKind = 'loopback' | 'lan' | 'internet' | 'vpn' | 'relay';

export type PageReport = {
  isConnected: boolean;
  failure?: Failure;
  detail?: string;
  connectMs?: number;
  roundTripMs?: { median: number; worst: number };
  downloadMbps?: number;
  uploadMbps?: number;
  localCandidates: string[];
  /** External addresses of the phone before it left Wi-Fi. */
  wifiCandidates?: string[];
  selectedPair?: string;
  stunErrors: string[];
  browser: string;
  /** Moments of the mobile check, in milliseconds of the machine's clock. */
  pressedAt?: number;
  /** Set instead of `pressedAt` when the channel opened before the button was pressed. */
  openedAt?: number;
  endedAt?: number;
};

export type MachineReport = {
  state: string;
  localCandidates: string[];
  remoteCandidates: string[];
  selectedPair?: string;
  path?: PathKind;
  /** Whether the machine can find the browser by the `.local` name from its candidate. */
  hiddenAddress?: {
    isResolvedBySystem: boolean;
    isResolvedByMulticast: boolean;
  };
  egress: Egress;
  /** VPN was turned on, off or switched after the attempt had been prepared. */
  isRouteChanged?: boolean;
  codeEnteredAt?: number;
};

export type AttemptResult = {
  id: string;
  startedAt: string;
  mode: Mode;
  /** The second try, with an address that the real link would not know by itself. */
  isHinted: boolean;
  /** Absent while the machine has not received the report of the page. */
  machine?: MachineReport;
  page?: PageReport;
};

export type AttemptOffer = {
  id: string;
  startedAt: string;
  /** The machine's clock, the page counts its own moments from it. */
  sentAt: number;
  sdp: string;
};

export type FirewallCommands = { open: string; check: string; close: string };

export type Status = {
  phoneUrl?: string;
  phoneQrSvg?: string;
  warnings: string[];
  firewall?: FirewallCommands;
  results: AttemptResult[];
};

export const SECRET_HEADER = 'x-probe-secret';
export const DOWNLOAD_BYTES = 5 * 2 ** 20;
export const UPLOAD_BYTES = 2 * 2 ** 20;
export const CHUNK_BYTES = 64 * 1024;
export const MESSAGE_LIMIT = 64 * 1024;
/** libjuice gives up this long after the code is entered, and cannot start over. */
export const MACHINE_TRIES_MS = 39_000;
/**
 * Both sides have to try together at least this long before a failure means anything.
 */
export const MIN_OVERLAP_MS = 10_000;
export const PRESS_WITHIN_SECONDS = 25;

export type ChannelCommand =
  | { type: 'ping'; sentAt: number }
  | { type: 'download' }
  | { type: 'report'; report: PageReport };

export type ChannelReply =
  | { type: 'pong'; sentAt: number }
  | { type: 'received'; bytes: number }
  | { type: 'result'; result: AttemptResult };

// Crockford base32: no letters that look like digits.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const checksum = (bytes: number[], attemptId: string) => {
  let hash = 0x811c9dc5;
  for (const byte of [...bytes, ...new TextEncoder().encode(attemptId)])
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return (hash ^ (hash >>> 12) ^ (hash >>> 24)) & 0xfff;
};

/** Packs an external IPv4 address into 12 characters a person can retype. */
export const encodeAddress = (
  address: string,
  port: number,
  attemptId: string,
) => {
  const bytes = [...address.split('.').map(Number), port >> 8, port & 255];
  const packed = bytes.reduce((sum, byte) => (sum << 8n) | BigInt(byte), 0n);
  let value = (packed << 12n) | BigInt(checksum(bytes, attemptId));
  let code = '';
  for (let index = 0; index < 12; index++) {
    code = ALPHABET[Number(value & 31n)] + code;
    value >>= 5n;
  }
  return code.replace(/(.{4})(?=.)/g, '$1-');
};

/** Returns nothing when the code has a typo or belongs to another attempt. */
export const decodeAddress = (code: string, attemptId: string) => {
  const letters = code
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (letters.length !== 12) return;
  let value = 0n;
  for (const letter of letters) {
    const digit = ALPHABET.indexOf(letter);
    if (digit < 0) return;
    value = (value << 5n) | BigInt(digit);
  }
  const bytes = [5, 4, 3, 2, 1, 0].map((index) =>
    Number((value >> BigInt(12 + index * 8)) & 255n),
  );
  if (checksum(bytes, attemptId) !== Number(value & 0xfffn)) return;
  return {
    address: bytes.slice(0, 4).join('.'),
    port: bytes[4]! * 256 + bytes[5]!,
  };
};

export const candidateFields = (candidate: string) => {
  const fields = candidate.replace(/^a=/, '').split(' ');
  return {
    address: fields[4] ?? '',
    port: Number(fields[5]),
    type: fields[7] as CandidateType,
  };
};

export const describeCandidate = (candidate: string) => {
  const { address, port, type } = candidateFields(candidate);
  return `${type} ${address}:${port}`;
};

export const candidatesOf = (sdp: string) =>
  sdp
    .split(/\r?\n/)
    .filter((line) => line.startsWith('a=candidate:'))
    .map((line) => line.slice(2));

export const withoutCandidates = (sdp: string) =>
  sdp.replace(/a=(candidate:.*|end-of-candidates)\r?\n/g, '');

/** External IPv4 addresses with ports among the described candidates. */
export const externalAddresses = (candidates: string[]) => [
  ...new Set(
    candidates.flatMap(
      (candidate) =>
        candidate.match(/^srflx (\d+\.\d+\.\d+\.\d+:\d+)$/)?.[1] ?? [],
    ),
  ),
];

/** Carriers with one address for many people are rare enough to call this one network. */
export const isSameExternalAddress = (first: string[], second: string[]) => {
  const hosts = (candidates: string[]) =>
    externalAddresses(candidates).map((address) => address.split(':')[0]);
  const known = hosts(second);
  return hosts(first).some((host) => known.includes(host));
};
