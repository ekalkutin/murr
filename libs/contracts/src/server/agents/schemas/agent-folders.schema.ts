import { z } from 'zod';

import { AgentsLimits, AgentsValidation } from '../validation.ts';

/** Linux, macOS and Windows: the server does not know which one the machine has. */
const absolutePathPattern = /^(?:\/|[A-Za-z]:[\\/]|\\\\)[^\0\r\n]*$/;

/**
 * Folders an agent works with besides its own one. They may be missing on the
 * machine, then the agent works without them.
 */
export const agentFoldersSchema = z
  .array(
    z
      .string()
      .trim()
      .max(AgentsLimits.folderMaxLength, AgentsValidation.FolderInvalid)
      .regex(absolutePathPattern, AgentsValidation.FolderInvalid),
  )
  .max(AgentsLimits.foldersMaxCount, AgentsValidation.TooManyFolders)
  .transform((folders) => [...new Set(folders)]);
