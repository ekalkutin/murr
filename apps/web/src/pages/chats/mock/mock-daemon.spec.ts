import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ActionStatus,
  ApprovalOptionKind,
  ApprovalStatus,
  ChatCommand,
  ChatEvent,
  chatEventSchema,
  ChatItemKind,
  CHATS_PROTOCOL_VERSION,
  ChatsErrorCode,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  RunStatus,
  type ChatCommandDto,
  type ChatEventDto,
} from '@murr/contracts/daemon/chats';

import { buildFeed } from '../model/chat-feed';
import type { NewCommand } from '../model/connected-machines';
import {
  initialMachineChats,
  machineChatsReducer,
  type MachineChats,
} from '../model/machine-chats';

import { MockChat } from './mock-chat';
import { MockDaemon, type Replies } from './mock-daemon';
import { createScenario, Scenario } from './scenarios';

const AGENT_ID = '7f1f2a10-3c55-4a36-8f0a-51f6a2c4d001';
const LONG_ENOUGH_MS = 60_000;

const replies: Replies = {
  toMessage: (text) => [{ kind: 'say', text: `reply to ${text}` }],
  toContinue: () => [{ kind: 'say', text: 'going on' }],
  toApproval: () => [{ kind: 'say', text: 'decided' }],
  toAnswers: () => [{ kind: 'say', text: 'answered' }],
};

/** The daemon together with the state of a client. */
const connect = (chats: MockChat[]) => {
  const daemon = new MockDaemon(chats, { replies });
  const events: ChatEventDto[] = [];
  let state: MachineChats = initialMachineChats;
  daemon.listen((event) => {
    events.push(chatEventSchema.parse(event));
    state = machineChatsReducer(state, { type: 'event-received', event });
  });
  const send = (data: NewCommand) => {
    const command: ChatCommandDto = { ...data, id: crypto.randomUUID() };
    state = machineChatsReducer(state, {
      type: 'command-sent',
      command,
      sentAt: new Date().toISOString(),
    });
    daemon.handle(command);
  };
  send({
    command: ChatCommand.Subscribe,
    data: { protocolVersion: CHATS_PROTOCOL_VERSION, cursor: null },
  });
  return {
    daemon,
    events,
    send,
    get state() {
      return state;
    },
    texts: (chatId: string) =>
      buildFeed(state, AGENT_ID, chatId).flatMap((entry) =>
        entry.kind === 'item' && entry.item.kind === ChatItemKind.Message
          ? [entry.item.text]
          : [],
      ),
  };
};

const message = (text: string) => ({ id: crypto.randomUUID(), text });

const startedChat = () => {
  const chat = new MockChat(AGENT_ID, 'chat');
  chat.startRun();
  chat.accountMessage('task');
  return chat;
};

const rejection = (events: ChatEventDto[]) =>
  events.flatMap((event) =>
    event.event === ChatEvent.CommandRejected ? [event.data.code] : [],
  );

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('MockDaemon', () => {
  it('streams a reply in a new chat and ends the run', async () => {
    const client = connect([]);
    const chatId = crypto.randomUUID();
    client.send({
      command: ChatCommand.CreateChat,
      data: { chatId, agentId: AGENT_ID, message: message('hello there') },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(client.texts(chatId)).toEqual([
      'hello there',
      'reply to hello there',
    ]);
    expect(client.state.chats[chatId]?.latestRun.status).toBe(
      RunStatus.Completed,
    );
    expect(client.state.requests).toEqual({});
    const chunks = client.events.filter(
      ({ event }) => event === ChatEvent.MessageChunk,
    );
    expect(chunks).toHaveLength(4);
  });

  it('leaves a stopped reply unfinished', async () => {
    const chat = startedChat();
    const client = connect([chat]);
    client.daemon.work(chat, [
      { kind: 'act', title: 'step', ms: 10 },
      { kind: 'say', text: 'one two three four five six seven eight' },
      { kind: 'act', title: 'never', ms: 10 },
    ]);
    await vi.advanceTimersByTimeAsync(200);
    client.send({
      command: ChatCommand.StopRun,
      data: { runId: chat.run.id },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(chat.run.status).toBe(RunStatus.Cancelled);
    expect(chat.items.at(-1)).toMatchObject({
      kind: ChatItemKind.Message,
      status: MessageStatus.Unfinished,
    });
  });

  it('queues a message while an approval is open', async () => {
    const chat = startedChat();
    const approval = chat.approval({
      title: 'rm',
      description: null,
      options: [{ id: 'yes', kind: ApprovalOptionKind.Approve, name: 'Yes' }],
    });
    chat.setRunStatus(RunStatus.Waiting);
    const client = connect([chat]);
    client.send({
      command: ChatCommand.SendMessage,
      data: { chatId: chat.id, message: message('more') },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(chat.items.at(-1)).toMatchObject({
      delivery: MessageDelivery.Pending,
    });
    expect(chat.pending).toHaveLength(1);

    client.send({
      command: ChatCommand.AnswerApproval,
      data: { approvalId: approval.id, optionId: 'yes' },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(chat.items.find(({ id }) => id === approval.id)).toMatchObject({
      status: ApprovalStatus.Approved,
    });
    expect(
      chat.items.filter(({ kind }) => kind === ChatItemKind.Message),
    ).toMatchObject([
      { text: 'task' },
      { text: 'more', delivery: MessageDelivery.Delivered },
      { text: 'decided' },
      { text: 'reply to more' },
    ]);
  });

  it('skips open questions when a message comes instead', async () => {
    const chat = startedChat();
    const form = chat.questionForm([
      {
        id: 'q',
        header: null,
        text: 'Which?',
        options: [],
        multiSelect: false,
        allowsOwnAnswer: true,
      },
    ]);
    chat.setRunStatus(RunStatus.Waiting);
    const client = connect([chat]);
    client.send({
      command: ChatCommand.SendMessage,
      data: { chatId: chat.id, message: message('whatever') },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(chat.items.find(({ id }) => id === form.id)).toMatchObject({
      status: QuestionFormStatus.Skipped,
    });
    expect(client.texts(chat.id).at(-1)).toBe('reply to whatever');
  });

  it('leaves an undelivered message behind until it is sent again', async () => {
    const chat = startedChat();
    const lost = chat.accountMessage('lost', MessageDelivery.Undelivered);
    chat.setRunStatus(RunStatus.Cancelled);
    const client = connect([chat]);
    client.send({
      command: ChatCommand.SendMessage,
      data: { chatId: chat.id, message: message('next') },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
    const current = () => chat.items.find(({ id }) => id === lost.id);
    expect(current()).toMatchObject({ delivery: MessageDelivery.Undelivered });

    client.send({
      command: ChatCommand.ResendMessage,
      data: {
        messageId: lost.id,
        runId: lost.runId,
        delivery: MessageDelivery.Undelivered,
      },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
    expect(current()).toMatchObject({
      delivery: MessageDelivery.Delivered,
      position: lost.position,
      runId: chat.run.id,
    });
  });

  it('sends an unknown message again instead of continuing the run', async () => {
    const chat = startedChat();
    const unknown = chat.accountMessage('maybe', MessageDelivery.Unknown);
    chat.setRunStatus(RunStatus.Interrupted);
    const client = connect([chat]);
    client.send({
      command: ChatCommand.ContinueRun,
      data: { runId: chat.run.id },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(rejection(client.events)).toEqual([ChatsErrorCode.RunNeedsResend]);
    expect(client.state.chats[chat.id]?.unknownMessageId).toBe(unknown.id);

    client.send({
      command: ChatCommand.ResendMessage,
      data: {
        messageId: unknown.id,
        runId: unknown.runId,
        delivery: MessageDelivery.Unknown,
      },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
    expect(client.texts(chat.id)).toEqual([
      'maybe',
      'going on',
      'reply to maybe',
    ]);
  });

  it('archives a chat without work and restores it with a message', async () => {
    const chat = startedChat();
    const client = connect([chat]);
    const archive = async () => {
      client.send({
        command: ChatCommand.ArchiveChat,
        data: { chatId: chat.id },
      });
      await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
      return client.state.chats[chat.id]?.archivedAt;
    };

    expect(await archive()).toBeUndefined();
    expect(rejection(client.events)).toEqual([
      ChatsErrorCode.ChatNotArchivable,
    ]);

    chat.setRunStatus(RunStatus.Completed);
    expect(await archive()).toBeDefined();

    client.send({
      command: ChatCommand.SendMessage,
      data: {
        chatId: chat.id,
        message: { id: crypto.randomUUID(), text: 'again' },
      },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
    expect(client.state.chats[chat.id]?.archivedAt).toBeUndefined();
  });

  it('continues an interrupted run with its undelivered messages', async () => {
    const chat = startedChat();
    chat.action('step', ActionStatus.Cancelled);
    chat.accountMessage('lost', MessageDelivery.Undelivered);
    chat.setRunStatus(RunStatus.Interrupted);
    const client = connect([chat]);
    client.send({
      command: ChatCommand.ContinueRun,
      data: { runId: chat.run.id },
    });
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(chat.items.at(-2)).toMatchObject({
      text: 'lost',
      delivery: MessageDelivery.Delivered,
    });
    expect(client.texts(chat.id).at(-1)).toBe('going on');
  });
});

describe('createScenario', () => {
  it.each(Object.values(Scenario))('%s fits the contract', async (name) => {
    const { chats } = createScenario(name);
    const client = connect(chats);
    await vi.advanceTimersByTimeAsync(1000);
    for (const { id: chatId } of chats)
      client.send({
        command: ChatCommand.LoadItems,
        data: { chatId, beforePosition: null },
      });
    await vi.advanceTimersByTimeAsync(1000);

    expect(Object.keys(client.state.histories)).toHaveLength(chats.length);
    expect(rejection(client.events)).toEqual([]);
  });
});
