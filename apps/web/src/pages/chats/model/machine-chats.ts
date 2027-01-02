import {
  ChatCommand,
  ChatEvent,
  ChatItemKind,
  ChatsErrorCode,
  MessageAuthor,
  type ChatCommandDto,
  type ChatDto,
  type ChatEventDto,
  type ReceivedChatItemDto,
  type RunDto,
} from '@murr/contracts/daemon/chats';
import { LinkStatus, type LinkState } from '@murr/link/client';

import { chatIdOf } from './request-chat';
import type { UnsentMessage } from './unsent-messages';

/** A command the daemon has not accepted yet. */
export type Request = {
  command: ChatCommandDto;
  sentAt: string;
  /** Done, but the message has not come back yet. */
  isAccepted: boolean;
  rejection: ChatsErrorCode | null;
  /** From before the page was opened, so the machine may have it already. */
  isLeftover: boolean;
  /** Waits for the user to send it again. */
  isHeld: boolean;
};

export type MachineChats = {
  link: LinkState;
  /** From a loss of the link until the next one, retries included. */
  isLinkLost: boolean;
  /** `false` until the first snapshot. */
  isLoaded: boolean;
  chats: Record<string, ChatDto>;
  runs: Record<string, RunDto>;
  items: Record<string, ReceivedChatItemDto>;
  /** Chats with at least one loaded page. */
  histories: Record<string, History>;
  requests: Record<string, Request>;
};

type History = {
  hasMore: boolean;
  /** `null` in a chat without items. */
  firstPosition: number | null;
};

export type MachineChatsAction =
  | { type: 'link-changed'; link: LinkState }
  | { type: 'event-received'; event: ChatEventDto }
  | { type: 'command-sent'; command: ChatCommandDto; sentAt: string }
  | { type: 'messages-restored'; messages: UnsentMessage[] }
  | { type: 'rejection-dismissed'; commandId: string };

export const initialMachineChats: MachineChats = {
  link: { status: LinkStatus.Connecting },
  isLinkLost: false,
  isLoaded: false,
  chats: {},
  runs: {},
  items: {},
  histories: {},
  requests: {},
};

export const isOnline = ({ link }: MachineChats): boolean =>
  link.status === LinkStatus.Online;

const omit = <T>(record: Record<string, T>, id: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([key]) => key !== id));

const byId = <T extends { id: string }>(values: T[]): Record<string, T> =>
  Object.fromEntries(values.map((value) => [value.id, value]));

const filter = <T>(
  record: Record<string, T>,
  isKept: (value: T) => boolean,
): Record<string, T> =>
  Object.fromEntries(
    Object.entries(record).filter(([, value]) => isKept(value)),
  );

/** The message a command brings to the chat for the first time. */
export const newMessageOf = ({ command, data }: ChatCommandDto) =>
  command === ChatCommand.CreateChat || command === ChatCommand.SendMessage
    ? data.message
    : null;

const accept = (state: MachineChats, commandId: string): MachineChats => {
  const request = state.requests[commandId];
  const message = request && newMessageOf(request.command);
  // No item comes for a leftover that the machine has had all along.
  const chatId = request && chatIdOf(state, request);
  const isOld = request?.isLeftover && !!chatId && !!state.histories[chatId];
  if (!message || isOld || state.items[message.id])
    return { ...state, requests: omit(state.requests, commandId) };
  // Stays on screen until the daemon sends the item itself.
  return {
    ...state,
    requests: {
      ...state.requests,
      [commandId]: { ...request, isAccepted: true },
    },
  };
};

const reject = (
  state: MachineChats,
  commandId: string,
  rejection: ChatsErrorCode,
): MachineChats => {
  const request = state.requests[commandId];
  if (!request) return state;
  // The mark moves on with the next message, nobody has to know.
  if (request.command.command === ChatCommand.MarkRead)
    return { ...state, requests: omit(state.requests, commandId) };
  return {
    ...state,
    requests: { ...state.requests, [commandId]: { ...request, rejection } },
  };
};

const isShownBy = (
  { command }: Request,
  items: Record<string, ReceivedChatItemDto>,
): boolean => {
  const message = newMessageOf(command);
  return !!message && !!items[message.id];
};

/** Loaded pages may be out of date, so they go together with old chats. */
const replaceChats = (
  state: MachineChats,
  chats: Record<string, ChatDto>,
): MachineChats => {
  const isErased = (chatId: string | null) =>
    !!chatId && !!state.chats[chatId] && !chats[chatId];
  return {
    ...state,
    isLoaded: true,
    chats,
    runs: {},
    items: {},
    histories: {},
    requests: filter(
      state.requests,
      (request) =>
        !isErased(chatIdOf(state, request)) &&
        // A leftover may be for a chat that was erased while the page was closed.
        !(
          request.command.command === ChatCommand.SendMessage &&
          !chats[request.command.data.chatId]
        ) &&
        // The last page comes first now.
        !(
          request.command.command === ChatCommand.LoadItems &&
          request.command.data.beforePosition !== null
        ),
    ),
  };
};

const changeItem = (
  state: MachineChats,
  item: ReceivedChatItemDto,
): MachineChats => ({
  ...state,
  items: { ...state.items, [item.id]: item },
  requests: filter(
    state.requests,
    (request) => !isShownBy(request, { [item.id]: item }),
  ),
});

const receive = (state: MachineChats, event: ChatEventDto): MachineChats => {
  switch (event.event) {
    case ChatEvent.ProtocolUnsupported:
      // Ends the link, whose state tells about it.
      return state;
    case ChatEvent.CommandAccepted:
      return accept(state, event.data.commandId);
    case ChatEvent.CommandRejected:
      return reject(state, event.data.commandId, event.data.code);
    case ChatEvent.Snapshot:
      return replaceChats(state, byId(event.data.chats));
    case ChatEvent.ItemsLoaded: {
      const { commandId, items, runs, hasMore } = event.data;
      const command = state.requests[commandId]?.command;
      if (command?.command !== ChatCommand.LoadItems) return state;
      const { chatId, beforePosition } = command.data;
      const loaded = byId(items);
      return {
        ...state,
        items: { ...state.items, ...loaded },
        runs: { ...state.runs, ...byId(runs) },
        histories: {
          ...state.histories,
          [chatId]: {
            hasMore,
            firstPosition: items[0]?.position ?? beforePosition,
          },
        },
        requests: filter(
          omit(state.requests, commandId),
          (request) =>
            !isShownBy(request, loaded) &&
            // An accepted message is on the last page or before it.
            !(
              request.isAccepted &&
              beforePosition === null &&
              chatIdOf(state, request) === chatId
            ),
        ),
      };
    }
    case ChatEvent.ChatChanged: {
      const { chat } = event.data;
      return { ...state, chats: { ...state.chats, [chat.id]: chat } };
    }
    case ChatEvent.ChatDeleted: {
      const { chatId } = event.data;
      return {
        ...state,
        chats: omit(state.chats, chatId),
        histories: omit(state.histories, chatId),
        runs: filter(state.runs, (run) => run.chatId !== chatId),
        items: filter(state.items, (item) => item.chatId !== chatId),
        requests: filter(
          state.requests,
          (request) => chatIdOf(state, request) !== chatId,
        ),
      };
    }
    case ChatEvent.RunChanged: {
      const { run } = event.data;
      return { ...state, runs: { ...state.runs, [run.id]: run } };
    }
    case ChatEvent.ItemChanged:
      return changeItem(state, event.data.item);
    case ChatEvent.MessageChunk: {
      const { messageId, offset, text } = event.data;
      const item = state.items[messageId];
      if (
        item?.kind !== ChatItemKind.Message ||
        item.author !== MessageAuthor.Agent
      )
        return state;
      return {
        ...state,
        items: {
          ...state.items,
          [messageId]: { ...item, text: item.text.slice(0, offset) + text },
        },
      };
    }
    case ChatEvent.MemoryListed:
    case ChatEvent.MemoryLoaded:
    case ChatEvent.MemorySaved:
    case ChatEvent.McpServersListed:
    case ChatEvent.McpServerUpdated:
    case ChatEvent.McpServerRemoved:
    case ChatEvent.McpServerChecked:
    case ChatEvent.McpSignInStarted:
    case ChatEvent.McpServersChanged:
    case ChatEvent.SkillsListed:
    case ChatEvent.SkillsFound:
    case ChatEvent.SkillPreviewed:
    case ChatEvent.SkillFileLoaded:
    case ChatEvent.SkillInstalled:
    case ChatEvent.SkillRemoved:
      return state;
  }
};

const isLost = (before: MachineChats, { status }: LinkState): boolean =>
  status === LinkStatus.Connecting
    ? before.isLinkLost || before.link.status === LinkStatus.Online
    : status !== LinkStatus.Online;

export const machineChatsReducer = (
  state: MachineChats,
  action: MachineChatsAction,
): MachineChats => {
  switch (action.type) {
    case 'link-changed':
      return {
        ...state,
        link: action.link,
        isLinkLost: isLost(state, action.link),
      };
    case 'event-received':
      return receive(state, action.event);
    case 'command-sent': {
      const { command, sentAt } = action;
      return {
        ...state,
        requests: {
          ...state.requests,
          [command.id]: {
            command,
            sentAt,
            isAccepted: false,
            rejection: null,
            isLeftover: !!state.requests[command.id],
            isHeld: false,
          },
        },
      };
    }
    case 'messages-restored':
      return {
        ...state,
        requests: {
          ...Object.fromEntries(
            action.messages.map((message) => [
              message.command.id,
              {
                ...message,
                isAccepted: false,
                rejection: null,
                isLeftover: true,
                isHeld: true,
              },
            ]),
          ),
          ...state.requests,
        },
      };
    case 'rejection-dismissed':
      return { ...state, requests: omit(state.requests, action.commandId) };
  }
};
