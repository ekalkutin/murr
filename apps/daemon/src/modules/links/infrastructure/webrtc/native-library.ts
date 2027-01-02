import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Library = Pick<typeof import('node-datachannel'), 'PeerConnection'>;

/** Его кладёт рядом с программой install.sh. */
const FILE = 'webrtc/node_datachannel.node';

let library: Library | null = null;

/**
 * В файл daemon её не собрать: она на C++. Поэтому в выпуске она лежит рядом, а
 * при запуске из репозитория — в node_modules. Загружается при первой связи:
 * поломка библиотеки не должна мешать машине быть в сети.
 *
 * Её `cleanup()` при остановке не вызываем: под нагрузкой он ронял процесс, а
 * потоки библиотеки и без него заканчиваются за секунду.
 */
export const loadWebRtc = (): Library => {
  if (library) return library;
  const require = createRequire(import.meta.url);
  const file = join(dirname(fileURLToPath(import.meta.url)), FILE);
  library = require(existsSync(file) ? file : 'node-datachannel') as Library;
  return library;
};
