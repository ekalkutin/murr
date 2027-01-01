import { homedir } from 'node:os';
import { join } from 'node:path';

export const murrHome = (): string =>
  process.env.MURR_HOME ?? join(homedir(), '.murr');
