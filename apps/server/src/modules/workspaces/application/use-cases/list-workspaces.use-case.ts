import { Injectable } from '@nestjs/common';

import type { WorkspaceDto } from '@murr/contracts/server/workspaces';

import type { AccountId } from '../../../../shared/kernel/index.js';
import { WorkspaceRepository } from '../ports/index.js';

@Injectable()
export class ListWorkspacesUseCase {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  public async execute(accountId: AccountId): Promise<WorkspaceDto[]> {
    const workspaces = await this.workspaces.findByMember(accountId);

    return workspaces.map(({ id, name }) => ({ id: id.value, name }));
  }
}
