import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import {
  MAIN_MEMORY_FILE,
  maxMemorySizeOf,
  memoryFileSchema,
  memorySizeOf,
} from '@murr/contracts/daemon/chats';

import { editMemory } from '../domain/edit-memory.js';
import { MemoryException } from '../domain/memory.exception.js';
import { UPDATE_MEMORY_TOOL } from '../domain/update-memory.js';

import { MemoryFolder } from './memory-folder.js';

const inputSchema = z.object({
  file: z
    .string()
    .default(MAIN_MEMORY_FILE)
    .describe(
      `${MAIN_MEMORY_FILE} or a topic: lowercase Latin letters, digits and hyphens, like build-notes.md`,
    ),
  oldText: z
    .string()
    .optional()
    .describe('The exact text to replace. Without it newText is added'),
  newText: z.string().describe('Empty removes oldText'),
});

/** Сам пишет в папку агента, поэтому работает и там, где файлы менять нельзя. */
export const registerUpdateMemory = (
  server: McpServer,
  agentFolder: string,
): void => {
  const folder = new MemoryFolder(agentFolder);

  server.registerTool(
    UPDATE_MEMORY_TOOL,
    {
      description:
        'Change your memory, which you have in all chats: add a note, replace or remove a part. A new topic file appears with its first note, an empty file disappears.',
      inputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ file, oldText, newText }) => {
      if (!memoryFileSchema.safeParse(file).success)
        return failure(
          `"${file}" is not a name for a file of the memory. Use ${MAIN_MEMORY_FILE} or a name like build-notes.md.`,
        );
      try {
        const text = await folder.change(file, (current) =>
          editMemory(current ?? '', { oldText, newText }),
        );
        return answer(
          text === null
            ? `${file} is empty and was removed.`
            : `Saved. ${file} takes ${memorySizeOf(text)} of ${maxMemorySizeOf(file)} bytes.`,
        );
      } catch (error) {
        if (error instanceof MemoryException) return failure(error.message);
        throw error;
      }
    },
  );
};

const answer = (text: string) => ({
  content: [{ type: 'text' as const, text }],
});
const failure = (text: string) => ({ ...answer(text), isError: true });
