import type { ChatDto } from '@murr/contracts/daemon/chats';

import {
  ChatMark,
  chatOfAgent,
  chatsMark,
  isArchived,
  isUnread,
} from './chat-status';
import type { ChatAgent } from './chats-source';
import type { MachineChats } from './machine-chats';
import type { ChatSelection } from './use-selection';

type AgentTabs = {
  /** Without the main chat, which has no tab to close. */
  chatIds: string[];
  shownId: string;
};

export type OpenChats = {
  selection: ChatSelection;
  /** Stays when the list of all chats is open. */
  lastAgentId: string | null;
  byAgent: Record<string, AgentTabs>;
};

export const noOpenChats: OpenChats = {
  selection: { agentId: null, chatId: null, isMemory: false },
  lastAgentId: null,
  byAgent: {},
};

/**
 * Skips chats that are in the archive or that their machine no longer has, once
 * it has told its chats. The tab before such a chat is shown instead. A restored
 * chat gets its tab back.
 */
export const withoutMissing = (
  openChats: OpenChats,
  agents: ChatAgent[],
  machines: Record<string, MachineChats>,
): OpenChats => {
  const byAgent = { ...openChats.byAgent };
  for (const agent of agents) {
    const { id, mainChatId, machine } = agent;
    const tabs = byAgent[id];
    const state = machine && machines[machine.id];
    if (!tabs || !state?.isLoaded) continue;
    const isShown = (chatId: string): boolean => {
      const chat = chatOfAgent(state, agent, chatId);
      return !!chat && !isArchived(chat);
    };
    byAgent[id] = {
      chatIds: tabs.chatIds.filter(isShown),
      shownId:
        tabs.chatIds
          .slice(0, tabs.chatIds.indexOf(tabs.shownId) + 1)
          .findLast(isShown) ?? mainChatId,
    };
  }
  return { ...openChats, byAgent };
};

/** A chat gets a tab when it is shown. */
export const showSelection = (
  openChats: OpenChats,
  selection: ChatSelection,
  agent: ChatAgent | undefined,
): OpenChats => {
  if (!agent) return { ...openChats, selection };
  const { chatId } = selection;
  const shown = { ...openChats, selection, lastAgentId: agent.id };
  if (!chatId) return shown;
  const chatIds = openChats.byAgent[agent.id]?.chatIds ?? [];
  const hasTab = chatId === agent.mainChatId || chatIds.includes(chatId);
  return {
    ...shown,
    byAgent: {
      ...openChats.byAgent,
      [agent.id]: {
        chatIds: hasTab ? chatIds : [...chatIds, chatId],
        shownId: chatId,
      },
    },
  };
};

export const closeChat = (
  openChats: OpenChats,
  { id, mainChatId }: ChatAgent,
  chatId: string,
): OpenChats => {
  const tabs = openChats.byAgent[id];
  if (!tabs) return openChats;
  const index = tabs.chatIds.indexOf(chatId);
  return {
    ...openChats,
    byAgent: {
      ...openChats.byAgent,
      [id]: {
        chatIds: tabs.chatIds.filter((openId) => openId !== chatId),
        shownId:
          tabs.shownId === chatId
            ? (tabs.chatIds[index - 1] ?? mainChatId)
            : tabs.shownId,
      },
    },
  };
};

const hasSameTabs = (a: AgentTabs | undefined, b: AgentTabs): boolean =>
  a?.chatIds.join() === b.chatIds.join();

/** Takes the tabs of another window, but not what it shows. */
export const withTabsOf = (own: OpenChats, other: OpenChats): OpenChats => {
  const changed = Object.entries(other.byAgent).filter(
    ([agentId, tabs]) => !hasSameTabs(own.byAgent[agentId], tabs),
  );
  if (!changed.length) return own;
  const byAgent = { ...own.byAgent };
  for (const [agentId, { chatIds, shownId }] of changed)
    byAgent[agentId] = {
      chatIds,
      shownId: own.byAgent[agentId]?.shownId ?? shownId,
    };
  return { ...own, byAgent };
};

/**
 * Where a click on the agent leads: to the chat that wants attention, then to
 * the last open one. If the agent is already on screen, to its main chat.
 */
export const chatToOpen = (
  { mainChatId }: ChatAgent,
  /** The latest first. */
  chats: ChatDto[],
  lastChatId: string | undefined,
  isAgentShown: boolean,
): string => {
  const main = chats.find(({ id }) => id === mainChatId);
  const side = chats.filter(({ id }) => id !== mainChatId);
  const isOnScreen = ({ id }: ChatDto) => isAgentShown && id === lastChatId;

  const waiting = side.find(({ needsAnswer }) => needsAnswer);
  if (waiting && !main?.needsAnswer && !isOnScreen(waiting)) return waiting.id;

  const mayOpenUnread =
    chatsMark(chats) === ChatMark.Unread &&
    !(main && isUnread(main)) &&
    (!isAgentShown || lastChatId === mainChatId);
  const unread = mayOpenUnread ? side.find(isUnread) : undefined;
  if (unread) return unread.id;

  return isAgentShown ? mainChatId : (lastChatId ?? mainChatId);
};
