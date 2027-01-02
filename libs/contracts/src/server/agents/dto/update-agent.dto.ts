import { z } from 'zod';

import { agentAvatarSchema, newAgentAvatarSchema } from './agent-avatar.dto.ts';
import { createAgentSchema } from './create-agent.dto.ts';

/** Without `permissionMode` or `folders` the agent keeps what it has. */
export const updateAgentSchema = createAgentSchema.extend({
  /** An `imageId` keeps the image the agent already has. */
  avatar: z.union([newAgentAvatarSchema, agentAvatarSchema]),
  /** An agent that lost its runtime can be edited before it gets a new one. */
  runtimeId: createAgentSchema.shape.runtimeId.nullable(),
});
export type UpdateAgentDto = z.infer<typeof updateAgentSchema>;
