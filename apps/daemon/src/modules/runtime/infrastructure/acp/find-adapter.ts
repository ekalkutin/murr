import { fileURLToPath } from 'node:url';

/** Путь к программе адаптера, `null`, если её нет. */
export const findAdapter = (packageName: string): string | null => {
  try {
    // `exports` пакетов прячет саму программу, но она лежит рядом с их `main`.
    const main = import.meta.resolve(packageName);
    return fileURLToPath(new URL('index.js', main));
  } catch {
    return null;
  }
};
