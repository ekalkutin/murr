import { z } from 'zod';

import { PermissionMode } from '../permission-mode.ts';

import { agentAvatarSchema } from './agent-avatar.dto.ts';

export const agentSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  instructions: z.string(),
  avatar: agentAvatarSchema,
  permissionMode: z.enum(PermissionMode),
  /** Absolute paths on the machine, besides the folder every agent has. */
  folders: z.array(z.string()),
  /** `null` after the machine of the runtime is unpaired. */
  runtimeId: z.uuid().nullable(),
});
export type AgentDto = z.infer<typeof agentSchema>;
