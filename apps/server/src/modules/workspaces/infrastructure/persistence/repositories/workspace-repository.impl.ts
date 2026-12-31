import { Injectable } from '@nestjs/common';

import { Database } from '../../../../../shared/database/index.js';
import type { AccountId } from '../../../../../shared/kernel/index.js';
import { WorkspaceRepository } from '../../../application/ports/index.js';
import { Workspace } from '../../../domain/entities/index.js';

@Injectable()
export class WorkspaceRepositoryImpl extends WorkspaceRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async save(workspace: Workspace): Promise<void> {
    const { Workspace: workspaces, Member: members } =
      this.database.writer.orm.workspaces;

    const workspaceId = workspace.id.value;
    const { name } = workspace;

    await workspaces.upsert({
      create: { id: workspaceId, name },
      update: { name },
    });
    for (const accountId of workspace.memberIds) {
      await members.upsert({
        create: { workspaceId, accountId: accountId.value },
        update: {},
      });
    }
  }

  public override async findByMember(
    accountId: AccountId,
  ): Promise<Workspace[]> {
    const rows = await this.database.reader.orm.workspaces.Workspace.where(
      (workspace) => workspace.members.some({ accountId: accountId.value }),
    )
      .include('members')
      .orderBy((workspace) => workspace.id.asc())
      .all();

    return rows.map((row) => Workspace.reconstitute(row));
  }
}
