import { Injectable } from '@nestjs/common';

import type {
  AccountId,
  WorkspaceId,
} from '../../../../shared/kernel/index.js';
import { WorkspaceNotFound } from '../exceptions/index.js';
import { WorkspaceRepository } from '../ports/index.js';

@Injectable()
export class EnsureWorkspaceMemberUseCase {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  /** Чужой workspace неотличим от несуществующего. */
  public async execute(
    workspaceId: WorkspaceId,
    accountId: AccountId,
  ): Promise<void> {
    const workspaces = await this.workspaces.findByMember(accountId);
    const isMember = workspaces.some(({ id }) => id.equals(workspaceId));

    if (!isMember) throw new WorkspaceNotFound();
  }
}
