import type { UpdateAgentDto } from '@murr/contracts/server/agents';

const isSameList = (left: string[] = [], right: string[] = []): boolean =>
  left.length === right.length &&
  left.every((it, index) => it === right[index]);

/** Another window may have limited the access since the form was opened. */
export const withoutUnchangedAccess = <Agent extends UpdateAgentDto>(
  agent: Agent,
  former: UpdateAgentDto,
): Agent => {
  const changes = { ...agent };
  if (agent.permissionMode === former.permissionMode)
    delete changes.permissionMode;
  if (isSameList(agent.folders, former.folders)) delete changes.folders;
  return changes;
};
