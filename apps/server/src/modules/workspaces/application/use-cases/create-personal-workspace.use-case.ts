import { Injectable } from '@nestjs/common';

import { UnitOfWork, type AccountId } from '../../../../shared/kernel/index.js';
import { Workspace } from '../../domain/entities/index.js';
import { WorkspaceRepository } from '../ports/index.js';

@Injectable()
export class CreatePersonalWorkspaceUseCase {
  constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(creatorId: AccountId, email: string): Promise<void> {
    const name = email.slice(0, email.lastIndexOf('@'));
    const workspace = Workspace.create({ name, creatorId });

    await this.unitOfWork.run(() => this.workspaces.save(workspace));
  }
}
