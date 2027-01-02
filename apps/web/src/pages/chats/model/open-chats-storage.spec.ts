import { expect, it } from 'vitest';

import type { AccountStorage } from '../../../shared/session';

import { noOpenChats } from './open-chats';
import { readOpenChats, writeOpenChats } from './open-chats-storage';

const storageWith = (value: string | null) => {
  let stored = value;
  return {
    get: () => stored,
    set: (_name: string, next: string | null) => void (stored = next),
  } as unknown as AccountStorage;
};

it('opens every stored tab once', () => {
  const storage = storageWith(
    JSON.stringify({
      lastAgentId: 'agent',
      byAgent: { agent: { chatIds: ['a', 'b', 'a'], shownId: 'b' } },
    }),
  );
  const byAgent = { agent: { chatIds: ['a', 'b'], shownId: 'b' } };
  expect(readOpenChats(storage).byAgent).toEqual(byAgent);
  writeOpenChats(storage, { ...noOpenChats, byAgent });
  expect(readOpenChats(storage)).toEqual({ ...noOpenChats, byAgent });
});

it('starts without tabs when the stored ones are broken', () => {
  for (const value of [null, '{', '{"byAgent": 1}'])
    expect(readOpenChats(storageWith(value))).toEqual(noOpenChats);
});
