import { useEffect, useMemo, useState } from 'react';

import type { ChatAgent } from './chats-source';
import {
  closeChat,
  showSelection,
  withoutMissing,
  type OpenChats,
} from './open-chats';
import { readOpenChats, writeOpenChats } from './open-chats-storage';
import { useChats } from './use-chats';
import type { ChatSelection } from './use-selection';

type Result = {
  openChats: OpenChats;
  close: (agent: ChatAgent, chatId: string) => OpenChats;
};

/** Follows the address and remembers the tabs of every agent on the device. */
export const useOpenChats = (selection: ChatSelection): Result => {
  const { agents, machines, openChatsKey } = useChats();
  const [stored, setStored] = useState(() => readOpenChats(openChatsKey));
  const { agentId, chatId } = selection;
  const openChats = useMemo(
    () => withoutMissing(stored, agents, machines),
    [stored, agents, machines],
  );

  if (
    stored.selection.agentId !== agentId ||
    stored.selection.chatId !== chatId
  )
    setStored(
      showSelection(
        stored,
        selection,
        agents.find(({ id }) => id === agentId),
      ),
    );

  useEffect(() => writeOpenChats(openChatsKey, stored), [openChatsKey, stored]);

  return {
    openChats,
    close: (agent, closedId) => {
      const next = closeChat(openChats, agent, closedId);
      setStored(next);
      return next;
    },
  };
};
