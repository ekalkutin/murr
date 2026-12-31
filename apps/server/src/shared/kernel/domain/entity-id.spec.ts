import { expect, expectTypeOf, it } from 'vitest';

import { EntityId, InvalidEntityId } from './entity-id.js';

class AccountId extends EntityId<'AccountId'> {}
class WorkspaceId extends EntityId<'WorkspaceId'> {}

it('generates a new id', () => {
  expect(new AccountId().equals(new AccountId())).toBe(false);
});

it('compares by value', () => {
  const id = new AccountId();

  expect(id.equals(new AccountId(id.value.toUpperCase()))).toBe(true);
});

it('serializes to a plain string', () => {
  const id = new AccountId();

  expect(JSON.stringify({ id })).toBe(`{"id":"${id.value}"}`);
});

it('rejects a value that is not a UUID', () => {
  expect(() => new AccountId('42')).toThrow(InvalidEntityId);
});

it('does not mix ids of different entities', () => {
  expectTypeOf<WorkspaceId>().not.toExtend<AccountId>();
});
