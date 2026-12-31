import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { AppModule } from '../../../../../app.module.js';
import { AccountId, UnitOfWork } from '../../../../../shared/kernel/index.js';
import { AccountRepository } from '../../../../identity/application/ports/index.js';
import { Account } from '../../../../identity/domain/entities/index.js';
import { WorkspaceRepository } from '../../../application/ports/index.js';
import { Workspace } from '../../../domain/entities/index.js';

let module: TestingModule;

beforeAll(async () => {
  module = await Test.createTestingModule({ imports: [AppModule] }).compile();
});

afterAll(() => module?.close());

it('updates saved aggregates instead of duplicating them', async () => {
  const accounts = module.get(AccountRepository);
  const workspaces = module.get(WorkspaceRepository);
  const id = new AccountId();
  const saveAll = (passwordHash: string, workspace: Workspace) =>
    module.get(UnitOfWork).run(async () => {
      await accounts.save(
        Account.reconstitute({
          id: id.value,
          email: 'save@example.com',
          passwordHash,
        }),
      );
      await workspaces.save(workspace);
    });

  const workspace = Workspace.create({ name: 'Before', creatorId: id });
  await saveAll('before', workspace);
  await saveAll(
    'after',
    Workspace.reconstitute({
      id: workspace.id.value,
      name: 'After',
      members: [{ accountId: id.value }],
    }),
  );

  expect((await accounts.findById(id))?.passwordHash).toBe('after');
  expect(await workspaces.findByMember(id)).toMatchObject([
    { id: workspace.id, name: 'After', memberIds: [id] },
  ]);
});
