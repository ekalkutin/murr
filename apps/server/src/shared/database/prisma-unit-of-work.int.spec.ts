import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { AppModule } from '../../app.module.js';
import { UnitOfWork } from '../kernel/index.js';

import { Database } from './database.js';

let module: TestingModule;
let unitOfWork: UnitOfWork;
let database: Database;

beforeAll(async () => {
  module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  unitOfWork = module.get(UnitOfWork);
  database = module.get(Database);
});

afterAll(() => module?.close());

const createAccount = async (email: string): Promise<void> => {
  await database.writer.orm.identity.Account.create({ email });
};

const accountExists = async (email: string): Promise<boolean> =>
  (await database.reader.orm.identity.Account.where({ email }).first()) !==
  null;

it('commits the work', async () => {
  await unitOfWork.run(() => createAccount('commit@example.com'));

  expect(await accountExists('commit@example.com')).toBe(true);
});

it('rolls back everything when the work fails', async () => {
  const work = unitOfWork.run(async () => {
    await createAccount('rollback@example.com');
    throw new Error('stop');
  });

  await expect(work).rejects.toThrow('stop');
  expect(await accountExists('rollback@example.com')).toBe(false);
});

it('joins an open transaction', async () => {
  const work = unitOfWork.run(async () => {
    await unitOfWork.run(() => createAccount('nested@example.com'));
    throw new Error('stop');
  });

  await expect(work).rejects.toThrow('stop');
  expect(await accountExists('nested@example.com')).toBe(false);
});

it('reads its own writes and hides them from others until commit', async () => {
  const written = Promise.withResolvers<void>();
  const checked = Promise.withResolvers<void>();

  const work = unitOfWork.run(async () => {
    await createAccount('isolated@example.com');
    const visibleInside = await accountExists('isolated@example.com');
    written.resolve();
    await checked.promise;
    return visibleInside;
  });
  await Promise.race([written.promise, work]);
  const visibleOutside = await accountExists('isolated@example.com');
  checked.resolve();

  expect(await work).toBe(true);
  expect(visibleOutside).toBe(false);
});

it('refuses to write without a transaction', async () => {
  await expect(createAccount('outside@example.com')).rejects.toThrow(
    'Write outside of UnitOfWork.run()',
  );
});
