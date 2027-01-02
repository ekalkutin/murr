import {
  ChatCommand,
  ChatItemKind,
  MessageAuthor,
  MessageStatus,
  RunStatus,
  type ActionDto,
  type ReceivedChatItemDto,
  type RunDto,
} from '@murr/contracts/daemon/chats';

import { newMessageOf, type MachineChats, type Request } from './machine-chats';

export type FeedItem = Exclude<ReceivedChatItemDto, ActionDto>;

export type FeedEntry =
  | { kind: 'time'; id: string; at: string }
  | { kind: 'item'; id: string; item: FeedItem; isGrouped: boolean }
  | { kind: 'actions'; id: string; actions: ActionDto[] }
  /** How a run ended, if not with a complete reply. */
  | { kind: 'outcome'; id: string; run: RunDto; isLatest: boolean }
  | { kind: 'outgoing'; id: string; text: string; request: Request };

const PAUSE_MS = 15 * 60_000;

const OUTCOMES: ReadonlySet<RunStatus> = new Set([
  RunStatus.Failed,
  RunStatus.Cancelled,
  RunStatus.Interrupted,
]);

const isAfterPause = (previous: string | undefined, next: string): boolean =>
  !previous || Date.parse(next) - Date.parse(previous) > PAUSE_MS;

const authorOf = (entry: FeedEntry | undefined): MessageAuthor | null =>
  entry?.kind === 'item' && entry.item.kind === ChatItemKind.Message
    ? entry.item.author
    : null;

const itemsOf = (state: MachineChats, chatId: string): ReceivedChatItemDto[] =>
  Object.values(state.items)
    .filter((item) => item.chatId === chatId)
    .toSorted((a, b) => a.position - b.position);

const runsOf = (state: MachineChats, chatId: string): RunDto[] => {
  const latestRun = state.chats[chatId]?.latestRun;
  const runs = { ...state.runs };
  if (latestRun) runs[latestRun.id] = latestRun;
  return Object.values(runs)
    .filter((run) => run.chatId === chatId)
    .toSorted((a, b) => a.position - b.position);
};

const requestsOf = (state: MachineChats, chatId: string): Request[] =>
  Object.values(state.requests).filter(
    ({ command }) =>
      (command.command === ChatCommand.CreateChat ||
        command.command === ChatCommand.SendMessage) &&
      command.data.chatId === chatId,
  );

const appendItem = (feed: FeedEntry[], item: ReceivedChatItemDto): void => {
  const last = feed.at(-1);
  if (item.kind !== ChatItemKind.Action) {
    const isGrouped =
      item.kind === ChatItemKind.Message && authorOf(last) === item.author;
    feed.push({ kind: 'item', id: item.id, item, isGrouped });
  } else if (last?.kind === 'actions') last.actions.push(item);
  else feed.push({ kind: 'actions', id: item.id, actions: [item] });
};

/** Known from the first message, before the machine creates the chat. */
const agentIdOf = (state: MachineChats, chatId: string): string | undefined => {
  if (state.chats[chatId]) return state.chats[chatId].agentId;
  for (const { command } of Object.values(state.requests))
    if (
      command.command === ChatCommand.CreateChat &&
      command.data.chatId === chatId
    )
      return command.data.agentId;
  return undefined;
};

/** Empty for a chat of another agent. */
export const buildFeed = (
  state: MachineChats,
  agentId: string,
  chatId: string,
): FeedEntry[] => {
  if ((agentIdOf(state, chatId) ?? agentId) !== agentId) return [];
  const feed: FeedEntry[] = [];
  const runs = runsOf(state, chatId);
  const ended = runs.map((run, index) => ({
    run,
    /** The next run starts here, so this one ends before it. */
    endsBefore: runs[index + 1]?.position ?? Infinity,
  }));
  const appendOutcomes = (position: number) => {
    while (ended[0] && ended[0].endsBefore <= position) {
      const { run, endsBefore } = ended.shift()!;
      if (OUTCOMES.has(run.status))
        feed.push({
          kind: 'outcome',
          id: `${run.id}-outcome`,
          run,
          isLatest: endsBefore === Infinity,
        });
    }
  };

  let previousAt: string | undefined;
  for (const item of itemsOf(state, chatId)) {
    appendOutcomes(item.position);
    if (isAfterPause(previousAt, item.createdAt))
      feed.push({ kind: 'time', id: `${item.id}-time`, at: item.createdAt });
    previousAt = item.createdAt;
    appendItem(feed, item);
  }
  appendOutcomes(Infinity);

  for (const request of requestsOf(state, chatId)) {
    const message = newMessageOf(request.command);
    if (message && !state.items[message.id])
      feed.push({ kind: 'outgoing', ...message, request });
  }
  return feed;
};

export const isWriting = (feed: FeedEntry[]): boolean =>
  feed.some(
    (entry) =>
      entry.kind === 'item' &&
      entry.item.kind === ChatItemKind.Message &&
      entry.item.author === MessageAuthor.Agent &&
      entry.item.status === MessageStatus.Streaming &&
      entry.item.text !== '',
  );
