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
  await database.writer.orm.identity.Account.create({
    email,
    passwordHash: 'hash',
  });
};

const accountExists = async (email: string): Promise<boolean> =>
  (await database.reader.orm.identity.Account.where({ email }).first()) !==
  null;

it('answers a ping', async () => {
  await expect(database.ping()).resolves.toBeUndefined();
});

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

it('rolls back when a nested failure is swallowed', async () => {
  const failure = new Error('stop');

  const work = unitOfWork.run(async () => {
    await createAccount('outer@example.com');
    await unitOfWork
      .run(async () => {
        await createAccount('inner@example.com');
        throw failure;
      })
      .catch(() => undefined);
  });

  await expect(work).rejects.toMatchObject({
    message: 'Nested UnitOfWork.run() failed',
    cause: failure,
  });
  expect(await accountExists('outer@example.com')).toBe(false);
  expect(await accountExists('inner@example.com')).toBe(false);
});

it('fails when a query error is swallowed', async () => {
  await unitOfWork.run(() => createAccount('taken@example.com'));

  const work = unitOfWork.run(async () => {
    await createAccount('lost@example.com');
    await createAccount('taken@example.com').catch(() => undefined);
  });

  await expect(work).rejects.toThrow('Transaction cannot be committed');
  expect(await accountExists('lost@example.com')).toBe(false);
});

it.each<[string, () => Promise<unknown>]>([
  ['read', () => accountExists('late@example.com')],
  ['write', () => createAccount('late@example.com')],
  ['nested run', () => unitOfWork.run(() => createAccount('late@example.com'))],
])('explains a %s that was not awaited', async (_, lateWork) => {
  const finished = Promise.withResolvers<void>();
  let background: Promise<unknown> | undefined;

  await unitOfWork.run(async () => {
    background = finished.promise.then(lateWork);
  });
  finished.resolve();

  await expect(background).rejects.toThrow(
    'UnitOfWork.run() has already finished',
  );
  expect(await accountExists('late@example.com')).toBe(false);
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

it('refuses to write through the reader outside a transaction', async () => {
  const write = database.reader.orm.identity.Account.create({
    email: 'reader@example.com',
    passwordHash: 'hash',
  });

  await expect(write).rejects.toThrow('read-only transaction');
  expect(await accountExists('reader@example.com')).toBe(false);
});

it('keeps the reader read-only after a transaction', async () => {
  await unitOfWork.run(() => createAccount('before@example.com'));

  const { reader } = database;
  const write = reader.execute(
    reader.raw.sql`DELETE FROM identity.account`.affectedCount().build(),
  );

  await expect(write).rejects.toThrow('read-only transaction');
  expect(await accountExists('before@example.com')).toBe(true);
});
