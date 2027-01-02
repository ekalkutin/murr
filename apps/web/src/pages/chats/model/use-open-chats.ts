import { useEffect, useMemo, useState } from 'react';

import type { ChatAgent } from './chats-source';
import {
  closeChat,
  showSelection,
  withoutMissing,
  withTabsOf,
  type OpenChats,
} from './open-chats';
import { readOpenChats, writeOpenChats } from './open-chats-storage';
import { useChats } from './use-chats';
import type { ChatSelection } from './use-selection';

type Result = {
  openChats: OpenChats;
  close: (agent: ChatAgent, chatId: string) => OpenChats;
};

/**
 * Follows the address and remembers the tabs of every agent on the device.
 * All windows have the same tabs, but every one shows its own chat.
 */
export const useOpenChats = (selection: ChatSelection): Result => {
  const { agents, machines, storage } = useChats();
  const [current, setCurrent] = useState(() => readOpenChats(storage));
  const { agentId, chatId } = selection;
  const openChats = useMemo(
    () => withoutMissing(current, agents, machines),
    [current, agents, machines],
  );

  if (
    current.selection.agentId !== agentId ||
    current.selection.chatId !== chatId
  )
    setCurrent(
      showSelection(
        current,
        selection,
        agents.find(({ id }) => id === agentId),
      ),
    );

  useEffect(
    () =>
      storage.subscribe(() =>
        setCurrent((own) => withTabsOf(own, readOpenChats(storage))),
      ),
    [storage],
  );
  useEffect(() => writeOpenChats(storage, current), [storage, current]);

  return {
    openChats,
    close: (agent, closedId) => {
      const next = closeChat(openChats, agent, closedId);
      setCurrent(next);
      return next;
    },
  };
};
