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

import { ConnectionStatus, type Connection } from './chats-source';

/** A command the daemon has not accepted yet. */
export type Request = {
  command: ChatCommandDto;
  sentAt: string;
  rejection: ChatsErrorCode | null;
};

export type MachineChats = {
  connection: Connection;
  /** From a loss of the connection until the next one, retries included. */
  isConnectionLost: boolean;
  /** The daemon speaks another version of the protocol. */
  isUnsupported: boolean;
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
  | { type: 'connection-changed'; connection: Connection }
  | { type: 'event-received'; event: ChatEventDto }
  | { type: 'command-sent'; command: ChatCommandDto; sentAt: string }
  | { type: 'rejection-dismissed'; commandId: string };

export const initialMachineChats: MachineChats = {
  connection: { status: ConnectionStatus.Connecting },
  isConnectionLost: false,
  isUnsupported: false,
  isLoaded: false,
  chats: {},
  runs: {},
  items: {},
  histories: {},
  requests: {},
};

const omit = <T>(record: Record<string, T>, id: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([key]) => key !== id));

const byId = <T extends { id: string }>(values: T[]): Record<string, T> =>
  Object.fromEntries(values.map((value) => [value.id, value]));

const exceptChat = <T extends { chatId: string }>(
  record: Record<string, T>,
  chatId: string,
): Record<string, T> =>
  Object.fromEntries(
    Object.entries(record).filter(([, value]) => value.chatId !== chatId),
  );

/** The message a command brings to the chat for the first time. */
export const newMessageOf = ({ command, data }: ChatCommandDto) =>
  command === ChatCommand.CreateChat || command === ChatCommand.SendMessage
    ? data.message
    : null;

const accept = (state: MachineChats, commandId: string): MachineChats => {
  const request = state.requests[commandId];
  const message = request && newMessageOf(request.command);
  // Stays on screen until the daemon sends the item itself.
  if (message && !state.items[message.id]) return state;
  return { ...state, requests: omit(state.requests, commandId) };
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

const changeItem = (
  state: MachineChats,
  item: ReceivedChatItemDto,
): MachineChats => {
  const shown = Object.entries(state.requests).find(
    ([, { command }]) => newMessageOf(command)?.id === item.id,
  );
  return {
    ...state,
    items: { ...state.items, [item.id]: item },
    requests: shown ? omit(state.requests, shown[0]) : state.requests,
  };
};

const receive = (state: MachineChats, event: ChatEventDto): MachineChats => {
  switch (event.event) {
    case ChatEvent.ProtocolUnsupported:
      return { ...state, isUnsupported: true };
    case ChatEvent.CommandAccepted:
      return accept(state, event.data.commandId);
    case ChatEvent.CommandRejected:
      return reject(state, event.data.commandId, event.data.code);
    case ChatEvent.Snapshot:
      return {
        ...state,
        isUnsupported: false,
        isLoaded: true,
        chats: byId(event.data.chats),
        runs: {},
        items: {},
        histories: {},
      };
    case ChatEvent.ItemsLoaded: {
      const { commandId, items, runs, hasMore } = event.data;
      const command = state.requests[commandId]?.command;
      if (command?.command !== ChatCommand.LoadItems) return state;
      const { chatId, beforePosition } = command.data;
      return {
        ...state,
        items: { ...state.items, ...byId(items) },
        runs: { ...state.runs, ...byId(runs) },
        histories: {
          ...state.histories,
          [chatId]: {
            hasMore,
            firstPosition: items[0]?.position ?? beforePosition,
          },
        },
        requests: omit(state.requests, commandId),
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
        runs: exceptChat(state.runs, chatId),
        items: exceptChat(state.items, chatId),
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

const isLost = (before: MachineChats, { status }: Connection): boolean => {
  if (status !== ConnectionStatus.Connecting)
    return status === ConnectionStatus.Offline;
  return (
    before.isConnectionLost ||
    before.connection.status === ConnectionStatus.Online
  );
};

export const machineChatsReducer = (
  state: MachineChats,
  action: MachineChatsAction,
): MachineChats => {
  switch (action.type) {
    case 'connection-changed':
      return {
        ...state,
        connection: action.connection,
        isConnectionLost: isLost(state, action.connection),
      };
    case 'event-received':
      return receive(state, action.event);
    case 'command-sent': {
      const { command, sentAt } = action;
      return {
        ...state,
        requests: {
          ...state.requests,
          [command.id]: { command, sentAt, rejection: null },
        },
      };
    }
    case 'rejection-dismissed':
      return { ...state, requests: omit(state.requests, action.commandId) };
  }
};
