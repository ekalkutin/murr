import { Controller, Get } from '@nestjs/common';

import {
  WorkspacesApi,
  type WorkspaceDto,
} from '@murr/contracts/server/workspaces';

import { CurrentAccountId } from '../../../../shared/http/index.js';
import type { AccountId } from '../../../../shared/kernel/index.js';
import { ListWorkspacesUseCase } from '../../application/use-cases/index.js';

@Controller()
export class WorkspacesController {
  constructor(private readonly listWorkspacesUseCase: ListWorkspacesUseCase) {}

  @Get(WorkspacesApi.List)
  public async list(
    @CurrentAccountId() accountId: AccountId,
  ): Promise<WorkspaceDto[]> {
    return this.listWorkspacesUseCase.execute(accountId);
  }
}
