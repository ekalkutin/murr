const endingWithSlash = (path: string): string =>
  /[\\/]$/.test(path) ? path : `${path}${path.includes('\\') ? '\\' : '/'}`;

/** The folder of the list that already gives access to `path`. */
export const coveringFolder = (
  folders: string[],
  path: string,
): string | undefined => {
  const isPlain = !path.split(/[\\/]/).includes('..');

  return folders.find(
    (folder) =>
      endingWithSlash(path) === endingWithSlash(folder) ||
      (isPlain && path.startsWith(endingWithSlash(folder))),
  );
};
