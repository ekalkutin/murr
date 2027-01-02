import type { ChatDto } from '@murr/contracts/daemon/chats';

import { ChatMark, chatMark, sideChatsOfAgent } from './chat-status';
import type { ChatAgent } from './chats-source';
import type { MachineChats } from './machine-chats';

export const ChatSection = {
  NeedsYou: 'needs-you',
  Working: 'working',
  Rest: 'rest',
} as const;
export type ChatSection = (typeof ChatSection)[keyof typeof ChatSection];

export type AgentChat = { agent: ChatAgent; chat: ChatDto };

const sectionOf = (chat: ChatDto): ChatSection => {
  switch (chatMark(chat)) {
    case ChatMark.NeedsAnswer:
    case ChatMark.Broken:
    case ChatMark.Unread:
      return ChatSection.NeedsYou;
    case ChatMark.Working:
      return ChatSection.Working;
    case null:
      return ChatSection.Rest;
  }
};

/** Without main chats: the list of agents already shows them. */
export const allChats = (
  agents: ChatAgent[],
  machines: Record<string, MachineChats>,
): { section: ChatSection; chats: AgentChat[] }[] => {
  const all = agents
    .flatMap((agent) => {
      const state = agent.machine && machines[agent.machine.id];
      return state
        ? sideChatsOfAgent(state, agent).map((chat) => ({ agent, chat }))
        : [];
    })
    .toSorted((a, b) => b.chat.updatedAt.localeCompare(a.chat.updatedAt));

  return Object.values(ChatSection)
    .map((section) => ({
      section,
      chats: all.filter(({ chat }) => sectionOf(chat) === section),
    }))
    .filter(({ chats }) => chats.length > 0);
};
