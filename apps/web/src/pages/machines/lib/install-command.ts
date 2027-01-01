import { DEFAULT_SERVER_URL } from '@murr/contracts/server/address';

const INSTALL = `curl -fsSL ${DEFAULT_SERVER_URL}/install.sh | sh -s --`;

/** The packaged desktop app has its own origin and uses the default server. */
const usesDefaultServer = ({ origin, protocol }: Location) =>
  origin === DEFAULT_SERVER_URL || !protocol.startsWith('http');

/** Installs the daemon, pairs the machine and keeps it online. */
export const installCommand = (code: string) =>
  usesDefaultServer(window.location)
    ? `${INSTALL} ${code}`
    : `${INSTALL} ${code} --server ${window.location.origin}`;
