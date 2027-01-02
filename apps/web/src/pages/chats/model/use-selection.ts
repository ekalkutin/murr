import { useMatch } from 'react-router';

import { Routes } from '../../../shared/config';

export type ChatSelection = {
  agentId: string | null;
  /** `null` in a new chat. */
  chatId: string | null;
};

/** What the address says is open. */
export const useSelection = (): ChatSelection => {
  const newChat = useMatch(Routes.NewChat);
  const chat = useMatch(Routes.Chat);
  return {
    agentId: (newChat ?? chat)?.params.agentId ?? null,
    chatId: newChat ? null : (chat?.params.chatId ?? null),
  };
};
