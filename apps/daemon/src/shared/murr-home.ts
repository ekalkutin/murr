import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** Путь абсолютный: служба systemd работает из другой папки. */
export const murrHome = (): string =>
  resolve(process.env.MURR_HOME || join(homedir(), '.murr'));
