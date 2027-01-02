import path from 'node:path';

/** Лежит ли `target` в этой папке. Сама папка тоже считается. */
export const containsPath = (
  folder: string,
  target: string,
  { relative, isAbsolute, sep }: typeof path = path,
): boolean => {
  const way = relative(folder, target);
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
};
