import type { AgentDto } from '@murr/contracts/server/agents';

import type { Agent } from '../../domain/entities/index.js';

export const toAgentDto = (agent: Agent): AgentDto => ({
  id: agent.id.value,
  name: agent.name.value,
  description: agent.description,
  instructions: agent.instructions,
  avatar: agent.avatar,
  runtimeId: agent.runtimeId?.value ?? null,
});
