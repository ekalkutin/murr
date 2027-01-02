import { z } from 'zod';

import { PermissionMode } from '../permission-mode.ts';
import { agentFoldersSchema } from '../schemas/agent-folders.schema.ts';
import { agentNameSchema } from '../schemas/agent-name.schema.ts';
import { AgentsLimits, AgentsValidation } from '../validation.ts';

import { newAgentAvatarSchema } from './agent-avatar.dto.ts';

export const createAgentSchema = z.object({
  name: agentNameSchema,
  description: z
    .string()
    .trim()
    .min(1, AgentsValidation.DescriptionRequired)
    .max(
      AgentsLimits.descriptionMaxLength,
      AgentsValidation.DescriptionTooLong,
    ),
  instructions: z
    .string()
    .trim()
    .max(
      AgentsLimits.instructionsMaxLength,
      AgentsValidation.InstructionsTooLong,
    ),
  avatar: newAgentAvatarSchema,
  /** `PermissionMode.Ask` if not set. */
  permissionMode: z.enum(PermissionMode).optional(),
  /** None if not set. */
  folders: agentFoldersSchema.optional(),
  runtimeId: z.uuid(AgentsValidation.RuntimeRequired),
});
export type CreateAgentDto = z.infer<typeof createAgentSchema>;
