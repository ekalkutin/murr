import { afterEach, expect, it, vi } from 'vitest';

import { noOpenChats } from './open-chats';
import { readOpenChats } from './open-chats-storage';

const store = (value: string) =>
  vi.stubGlobal('localStorage', { getItem: () => value });

afterEach(() => vi.unstubAllGlobals());

it('opens every stored tab once', () => {
  store(
    JSON.stringify({
      lastAgentId: 'agent',
      byAgent: { agent: { chatIds: ['a', 'b', 'a'], shownId: 'b' } },
    }),
  );
  expect(readOpenChats('key').byAgent).toEqual({
    agent: { chatIds: ['a', 'b'], shownId: 'b' },
  });
});

it('starts without tabs when the stored ones are broken', () => {
  store('{"byAgent": 1}');
  expect(readOpenChats('key')).toEqual(noOpenChats);
});
