import { isIP } from 'node:net';

import { LinkLimits } from '@murr/contracts/daemon/links';

export type Candidate = Readonly<{ line: string; address: string }>;

const CANDIDATE =
  /^a=(candidate:\S+ 1 udp \d+ (\S+) \d+ typ (?:host|srflx)\b.*)$/i;
/** Так браузер прячет адрес в домашней сети. */
const HIDDEN_NAME = /^[\da-f-]{36}\.local$/i;
const ANY_CANDIDATE = /^\s*a=\s*(?:candidate|end-of-candidates)/im;

export const isHidden = ({ address }: Candidate): boolean =>
  HIDDEN_NAME.test(address);

/** Только адреса и имена `.local`: искать другие имена машина не должна. */
export const parseCandidates = (sdp: string): Candidate[] =>
  sdp
    .split(/\r?\n/)
    .flatMap((text) => {
      const [, line, address] = text.trim().match(CANDIDATE) ?? [];
      return line && address ? [{ line, address }] : [];
    })
    .filter((candidate) => isIP(candidate.address) || isHidden(candidate))
    .slice(0, LinkLimits.candidates);

export const withAddress = (
  { line, address }: Candidate,
  found: string,
): string => line.replace(address, found);

/** Оставшиеся библиотека приняла бы сама и стала бы искать имена из них в DNS. */
export const withoutCandidates = (sdp: string): string =>
  sdp
    .split(/(?<=\n)/)
    .filter((line) => !ANY_CANDIDATE.test(line))
    .join('');

/**
 * В режиме mirrored браузер Windows достаёт WSL только через 127.0.0.1, а
 * библиотека этот адрес не называет.
 */
export const withLoopback = (sdp: string): string => {
  const port = sdp.match(
    /^a=candidate:\S+ 1 udp \d+ \d+\.\d+\.\d+\.\d+ (\d+) typ host/im,
  )?.[1];
  if (!port) return sdp;
  return `${sdp.trimEnd()}\r\na=candidate:99 1 UDP 2130706431 127.0.0.1 ${port} typ host\r\n`;
};
