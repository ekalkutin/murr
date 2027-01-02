import { homedir } from 'node:os';
import { join } from 'node:path';

/** Сюда install.sh ставит Murr. В отличие от `murrHome()`, всё здесь можно скачать заново. */
export const murrData = (): string =>
  join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'murr');
