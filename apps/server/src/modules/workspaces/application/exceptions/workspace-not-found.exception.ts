import { WorkspacesErrorCode } from '@murr/contracts/server/workspaces';

import { NotFoundException } from '../../../../shared/kernel/index.js';

export class WorkspaceNotFound extends NotFoundException<WorkspacesErrorCode> {
  constructor() {
    super('Workspace is not found', WorkspacesErrorCode.WorkspaceNotFound);
  }
}
