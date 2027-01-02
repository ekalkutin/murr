import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { AppModule } from '../../../../../app.module.js';
import { AccountId, UnitOfWork } from '../../../../../shared/kernel/index.js';
import { AccountRepository } from '../../../application/ports/index.js';
import { Account } from '../../../domain/entities/index.js';

let module: TestingModule;

beforeAll(async () => {
  module = await Test.createTestingModule({ imports: [AppModule] }).compile();
});

afterAll(() => module?.close());

it('updates a saved account instead of duplicating it', async () => {
  const accounts = module.get(AccountRepository);
  const id = new AccountId();
  const save = (passwordHash: string) =>
    module.get(UnitOfWork).run(() =>
      accounts.save(
        Account.reconstitute({
          id: id.value,
          email: 'save@example.com',
          passwordHash,
          sessionsValidFrom: null,
        }),
      ),
    );

  await save('before');
  await save('after');

  expect((await accounts.findById(id))?.passwordHash).toBe('after');
});
