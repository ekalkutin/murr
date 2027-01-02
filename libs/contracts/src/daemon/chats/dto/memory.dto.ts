import { z } from 'zod';

/** What the agent always gets, every other file is a topic it opens itself. */
export const MAIN_MEMORY_FILE = 'MEMORY.md';

export const MemoryLimits = {
  mainFileMaxBytes: 8 * 1024,
  topicMaxBytes: 32 * 1024,
  topicsMaxCount: 50,
  fileNameMaxLength: 64,
} as const;

const TOPIC_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;

/** `MEMORY.md` or a topic such as `release-notes.md`. */
export const memoryFileSchema = z
  .string()
  .max(MemoryLimits.fileNameMaxLength)
  .refine(
    (name) =>
      name === MAIN_MEMORY_FILE ||
      // macOS and Windows would take it for the main file.
      (name !== MAIN_MEMORY_FILE.toLowerCase() && TOPIC_PATTERN.test(name)),
  );

/** Limits count bytes in UTF-8, as the disk does, not characters. */
export const memorySizeOf = (text: string): number => {
  let size = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    size += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return size;
};

export const maxMemorySizeOf = (file: string): number =>
  file === MAIN_MEMORY_FILE
    ? MemoryLimits.mainFileMaxBytes
    : MemoryLimits.topicMaxBytes;

/** Changes with the text. `null` while there is no file. */
export const memoryHashSchema = z.string().min(1).max(128).nullable();

export const memoryFileInfoSchema = z.object({
  file: memoryFileSchema,
  sizeBytes: z.int().nonnegative(),
  updatedAt: z.iso.datetime(),
});
export type MemoryFileInfoDto = z.infer<typeof memoryFileInfoSchema>;
