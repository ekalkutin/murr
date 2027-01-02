import { useState } from 'react';

import type { ChatAgent } from './chats-source';
import {
  closeChat,
  noOpenChats,
  showSelection,
  type OpenChats,
} from './open-chats';
import type { ChatSelection } from './use-selection';

type Result = {
  openChats: OpenChats;
  close: (agent: ChatAgent, chatId: string) => OpenChats;
};

/** Follows the address and remembers the tabs of every agent. */
export const useOpenChats = (
  selection: ChatSelection,
  agents: ChatAgent[],
): Result => {
  const [openChats, setOpenChats] = useState(noOpenChats);
  const { agentId, chatId } = selection;

  if (
    openChats.selection.agentId !== agentId ||
    openChats.selection.chatId !== chatId
  )
    setOpenChats(
      showSelection(
        openChats,
        selection,
        agents.find(({ id }) => id === agentId),
      ),
    );

  return {
    openChats,
    close: (agent, closedId) => {
      const next = closeChat(openChats, agent, closedId);
      setOpenChats(next);
      return next;
    },
  };
};
