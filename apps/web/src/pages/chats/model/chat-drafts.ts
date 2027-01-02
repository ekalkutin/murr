import { useCallback, useSyncExternalStore } from 'react';

import type { AccountStorage } from '../../../shared/session';

import type { ChatAgent } from './chats-source';
import type { MachineChats } from './machine-chats';
import { useChats } from './use-chats';

/** What the user has not sent yet. */
export const DraftKind = {
  Message: 'message',
  Answers: 'answers',
} as const;
export type DraftKind = (typeof DraftKind)[keyof typeof DraftKind];

/** The form of the page with threads, whose agent is not chosen for good. */
const ANY_AGENT = 'any';
const NEW_CHAT = 'new';

const PREFIX = 'draft';

export const draftName = (
  kind: DraftKind,
  agentId: string | null,
  chatId: string | null,
): string => [PREFIX, agentId ?? ANY_AGENT, chatId ?? NEW_CHAT, kind].join(':');

const draftsOf = (storage: AccountStorage) =>
  storage.names().flatMap((name) => {
    const [prefix, agentId = '', chatId = ''] = name.split(':');
    return prefix === PREFIX ? [{ name, agentId, chatId }] : [];
  });

export const dropDraftsOfChat = (
  storage: AccountStorage,
  erasedId: string,
): void => {
  for (const { name, chatId } of draftsOf(storage))
    if (chatId === erasedId) storage.set(name, null);
};

/** For chats and agents that were deleted while the page was closed. */
export const dropLostDrafts = (
  storage: AccountStorage,
  agents: ChatAgent[],
  machines: Record<string, MachineChats>,
): void => {
  const isLost = (agentId: string, chatId: string): boolean => {
    if (agentId === ANY_AGENT) return false;
    const agent = agents.find(({ id }) => id === agentId);
    if (!agent) return true;
    // The main chat may have a draft before its first message.
    if (chatId === NEW_CHAT || chatId === agent.mainChatId) return false;
    const state = agent.machine && machines[agent.machine.id];
    return !!state?.isLoaded && !state.chats[chatId];
  };
  for (const { name, agentId, chatId } of draftsOf(storage))
    if (isLost(agentId, chatId)) storage.set(name, null);
};

/** The same in all windows, until `null` takes it away. */
export const useDraft = (
  name: string,
): [draft: string | null, save: (draft: string | null) => void] => {
  const { storage } = useChats();
  return [
    useSyncExternalStore(storage.subscribe, () => storage.get(name)),
    useCallback((draft) => storage.set(name, draft || null), [storage, name]),
  ];
};
