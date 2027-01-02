import { useMatch } from 'react-router';

import { Routes } from '../../../shared/config';

import { AgentSection } from './agent-section';

export type ChatSelection = {
  agentId: string | null;
  /** `null` in a new chat and in a section. */
  chatId: string | null;
  section: AgentSection | null;
};

/** What the address says is open. */
export const useSelection = (): ChatSelection => {
  const newChat = useMatch(Routes.NewChat);
  const memory = useMatch(Routes.AgentMemory);
  const skills = useMatch(Routes.AgentSkills);
  const mcp = useMatch(Routes.AgentMcp);
  const chat = useMatch(Routes.Chat);
  const sectionOf = (): AgentSection | null => {
    if (memory) return AgentSection.Memory;
    if (skills) return AgentSection.Skills;
    return mcp ? AgentSection.Mcp : null;
  };
  const section = sectionOf();
  return {
    agentId:
      (newChat ?? memory ?? skills ?? mcp ?? chat)?.params.agentId ?? null,
    chatId: newChat || section ? null : (chat?.params.chatId ?? null),
    section,
  };
};
