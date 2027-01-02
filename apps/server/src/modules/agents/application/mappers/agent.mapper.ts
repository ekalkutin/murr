import type { AgentDto } from '@murr/contracts/server/agents';

import type { Agent } from '../../domain/entities/index.js';

import { toAvatarDto } from './avatar.mapper.js';

export const toAgentDto = (agent: Agent): AgentDto => ({
  id: agent.id.value,
  name: agent.name.value,
  description: agent.description,
  instructions: agent.instructions,
  avatar: toAvatarDto(agent.avatar),
  permissionMode: agent.permissionMode,
  folders: [...agent.folders],
  runtimeId: agent.runtimeId?.value ?? null,
});
