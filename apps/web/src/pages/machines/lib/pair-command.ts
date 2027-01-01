import { DEFAULT_SERVER_URL } from '@murr/contracts/server/machines';

/** The packaged desktop app has its own origin and uses the default server. */
const usesDefaultServer = ({ origin, protocol }: Location) =>
  origin === DEFAULT_SERVER_URL || !protocol.startsWith('http');

export const pairCommand = (code: string) =>
  usesDefaultServer(window.location)
    ? `murr pair ${code}`
    : `murr pair ${code} --server ${window.location.origin}`;
