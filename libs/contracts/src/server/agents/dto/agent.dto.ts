import { z } from 'zod';

import { agentAvatarSchema } from './agent-avatar.dto.ts';

export const agentSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  instructions: z.string(),
  avatar: agentAvatarSchema,
  /** `null` after the machine of the runtime is unpaired. */
  runtimeId: z.uuid().nullable(),
});
export type AgentDto = z.infer<typeof agentSchema>;
