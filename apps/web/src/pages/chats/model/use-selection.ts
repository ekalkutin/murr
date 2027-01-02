import { useMatch } from 'react-router';

import { Routes } from '../../../shared/config';

export type ChatSelection = {
  agentId: string | null;
  /** `null` in a new chat and in the memory. */
  chatId: string | null;
  isMemory: boolean;
};

/** What the address says is open. */
export const useSelection = (): ChatSelection => {
  const newChat = useMatch(Routes.NewChat);
  const memory = useMatch(Routes.AgentMemory);
  const chat = useMatch(Routes.Chat);
  return {
    agentId: (newChat ?? memory ?? chat)?.params.agentId ?? null,
    chatId: newChat || memory ? null : (chat?.params.chatId ?? null),
    isMemory: memory !== null,
  };
};
