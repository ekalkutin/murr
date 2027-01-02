import { z } from 'zod';

import { agentSchema } from '../../agents/dto/agent.dto.ts';
import { RuntimeKind } from '../runtime.ts';

/** What a machine needs to run an agent. */
export const machineAgentSchema = agentSchema
  .pick({
    id: true,
    name: true,
    instructions: true,
    permissionMode: true,
    folders: true,
  })
  .extend({ runtimeKind: z.enum(RuntimeKind) });
export type MachineAgentDto = z.infer<typeof machineAgentSchema>;
