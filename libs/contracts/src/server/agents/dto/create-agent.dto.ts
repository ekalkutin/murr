import { z } from 'zod';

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
  runtimeId: z.uuid(AgentsValidation.RuntimeRequired),
});
export type CreateAgentDto = z.infer<typeof createAgentSchema>;
