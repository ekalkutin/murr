/** Everything both the page and the machine use. Runs in the browser as is. */

export type Mode = 'computer' | 'wifi' | 'mobile';

export type CandidateType = 'host' | 'srflx' | 'prflx' | 'relay';

export type Failure =
  | 'no-webrtc'
  | 'signalling'
  | 'no-candidates'
  | 'no-external-address'
  | 'checks-failed'
  | 'handshake-failed'
  | 'channel-closed';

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
  selectedPair?: string;
  stunErrors: string[];
  browser: string;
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
  isInternetViaVpn: boolean;
};

export type AttemptResult = {
  id: string;
  startedAt: string;
  mode: Mode;
  /** The second try, with an address that the real link would not know by itself. */
  isHinted: boolean;
  machine: MachineReport;
  page?: PageReport;
};

export type AttemptOffer = { id: string; startedAt: string; sdp: string };

export type Status = {
  phoneUrl?: string;
  phoneQrSvg?: string;
  warnings: string[];
  isWaitingForCode: boolean;
  results: AttemptResult[];
};

export const SECRET_HEADER = 'x-probe-secret';
export const DOWNLOAD_BYTES = 5 * 2 ** 20;
export const UPLOAD_BYTES = 2 * 2 ** 20;
export const CHUNK_BYTES = 64 * 1024;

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
  return (hash ^ (hash >>> 8) ^ (hash >>> 16) ^ (hash >>> 24)) & 255;
};

/** Packs an external IPv4 address into 12 characters a person can retype. */
export const encodeAddress = (
  address: string,
  port: number,
  attemptId: string,
) => {
  const bytes = [...address.split('.').map(Number), port >> 8, port & 255];
  bytes.push(checksum(bytes, attemptId));
  let value = bytes.reduce((sum, byte) => (sum << 8n) | BigInt(byte), 0n);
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
  const bytes = [6, 5, 4, 3, 2, 1, 0].map((index) =>
    Number((value >> BigInt(index * 8)) & 255n),
  );
  const expected = bytes.pop();
  if (value >> 56n || checksum(bytes, attemptId) !== expected) return;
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
