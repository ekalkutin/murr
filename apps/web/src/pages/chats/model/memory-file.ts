import {
  MAIN_MEMORY_FILE,
  maxMemorySizeOf,
  memorySizeOf,
  type MemoryFileInfoDto,
  type MemoryLoadedDto,
} from '@murr/contracts/daemon/chats';

export type MemoryVersion = Pick<MemoryLoadedDto, 'text' | 'hash'>;

export type MemoryFile = {
  /** What the user started from. */
  base: MemoryVersion;
  /** `null` while the user has changed nothing. */
  draft: string | null;
  /** What the machine has by now, if somebody changed it under the draft. */
  newer: MemoryVersion | null;
};

const untouched = (base: MemoryVersion): MemoryFile => ({
  base,
  draft: null,
  newer: null,
});

export const withLoaded = (
  file: MemoryFile | undefined,
  loaded: MemoryVersion,
): MemoryFile => {
  if (!file || file.draft === null || file.draft === loaded.text)
    return untouched(loaded);
  return {
    ...file,
    newer: loaded.hash === file.base.hash ? null : loaded,
  };
};

export const withDraft = (file: MemoryFile, text: string): MemoryFile => ({
  ...file,
  draft: text === file.base.text && !file.newer ? null : text,
});

/** The user may have typed more while the text was being saved. */
export const withSaved = (
  file: MemoryFile,
  saved: MemoryVersion,
): MemoryFile =>
  file.draft === saved.text
    ? untouched(saved)
    : { base: saved, draft: file.draft, newer: null };

export const withNewerTaken = (file: MemoryFile): MemoryFile =>
  untouched(file.newer ?? file.base);

/** What the next change has to start from. */
export const baseHashOf = ({ base, newer }: MemoryFile): string | null =>
  (newer ?? base).hash;

export const isUnsaved = (file: MemoryFile | undefined): boolean =>
  !!file && file.draft !== null;

export const isTooLarge = (file: string, text: string): boolean =>
  memorySizeOf(text) > maxMemorySizeOf(file);

export type ListedMemoryFile = {
  file: string;
  /** `null` while there is no such file on the machine. */
  updatedAt: string | null;
};

/**
 * The main file is always there, even before it has a text. A topic that is gone
 * stays while it has unsaved changes.
 */
export const memoryFilesToShow = (
  listed: MemoryFileInfoDto[],
  opened: Record<string, MemoryFile>,
): { main: ListedMemoryFile; topics: ListedMemoryFile[] } => {
  const main = listed.find(({ file }) => file === MAIN_MEMORY_FILE);
  const topics: ListedMemoryFile[] = listed.filter(
    ({ file }) => file !== MAIN_MEMORY_FILE,
  );
  const lost = Object.keys(opened)
    .filter(
      (file) =>
        file !== MAIN_MEMORY_FILE &&
        isUnsaved(opened[file]) &&
        !topics.some((topic) => topic.file === file),
    )
    .map((file) => ({ file, updatedAt: null }));
  return {
    main: main ?? { file: MAIN_MEMORY_FILE, updatedAt: null },
    topics: [...topics, ...lost],
  };
};
