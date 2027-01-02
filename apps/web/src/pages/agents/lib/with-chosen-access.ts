import type { UpdateAgentDto } from '@murr/contracts/server/agents';

/** Another window may have changed what the user has not touched here. */
export const withChosenAccess = <Agent extends UpdateAgentDto>(
  agent: Agent,
  chosen: { permissionMode: boolean; folders: boolean },
): Agent => {
  const changes = { ...agent };
  if (!chosen.permissionMode) delete changes.permissionMode;
  if (!chosen.folders) delete changes.folders;
  return changes;
};
