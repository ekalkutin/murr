import { Routes } from '../../../shared/config';

/** What an agent has on its machine besides the chats. */
export const AgentSection = {
  Memory: 'memory',
  Skills: 'skills',
  Mcp: 'mcp',
} as const;
export type AgentSection = (typeof AgentSection)[keyof typeof AgentSection];

export const SECTION_ROUTES = {
  [AgentSection.Memory]: Routes.AgentMemory,
  [AgentSection.Skills]: Routes.AgentSkills,
  [AgentSection.Mcp]: Routes.AgentMcp,
} as const;
