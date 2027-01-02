import { z } from 'zod';

import { generatedAvatarSchema } from '../../agents/dto/agent-avatar.dto.ts';
import { agentSchema } from '../../agents/dto/agent.dto.ts';
import { RuntimeKind } from '../runtime.ts';

/**
 * What a machine needs to run an agent and to give it back to a server that has
 * lost it, see `DaemonEvent.OfferAgents`.
 */
export const machineAgentSchema = agentSchema
  .pick({
    id: true,
    name: true,
    description: true,
    instructions: true,
    permissionMode: true,
    folders: true,
  })
  .extend({
    runtimeKind: z.enum(RuntimeKind),
    /** `null` for an image: the machine does not get it. */
    avatar: generatedAvatarSchema.nullable(),
  });

/** Agents of a newer side are left out: they must not cost it the whole list. */
export const machineAgentListSchema = z.array(z.unknown()).transform((agents) =>
  agents.flatMap((agent) => {
    const known = machineAgentSchema.safeParse(agent);
    return known.success ? [known.data] : [];
  }),
);
export type MachineAgentDto = z.infer<typeof machineAgentSchema>;
