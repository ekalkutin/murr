import { open, readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** Иначе после отключения питания файлы могли бы оказаться пустыми. */
export const flushToDisk = async (folder: string): Promise<void> => {
  // Windows не даёт сбросить на диск папку и файл, открытый для чтения.
  if (process.platform === 'win32') return;

  const entries = await readdir(folder, {
    recursive: true,
    withFileTypes: true,
  });
  const paths = entries
    .filter((entry) => entry.isFile() || entry.isDirectory())
    .map((entry) => join(entry.parentPath, entry.name));

  for (const path of [...paths, folder]) {
    const handle = await open(path);
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  }
};
