import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it } from 'vitest';

import {
  ActionStatus,
  ApprovalOptionKind,
  ApprovalStatus,
  ChatCommand,
  ChatEvent,
  ChatItemKind,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  RunStatus,
} from '@murr/contracts/daemon/chats';

import { AgentEventType, RuntimeUpdating } from './application/ports/index.js';
import {
  settle,
  TestDaemon,
  type TestClient,
} from './testing/chats-harness.js';

const agentId = crypto.randomUUID();
let folder: string;
let path: string;
let daemon: TestDaemon;
let client: TestClient;

beforeEach(() => {
  Logger.overrideLogger(false);
  folder = mkdtempSync(join(tmpdir(), 'murr-chats-'));
  path = join(folder, 'chats.db');
  daemon = new TestDaemon(path);
  client = daemon.openClient();
});

afterEach(() => {
  daemon.crash();
  rmSync(folder, { recursive: true, force: true });
});

const createChat = async () => {
  const chatId = crypto.randomUUID();
  client.send({
    command: ChatCommand.CreateChat,
    data: {
      chatId,
      agentId,
      message: { id: crypto.randomUUID(), text: 'First' },
    },
  });
  await settle();
  return chatId;
};

const say = async (chatId: string, text: string) => {
  client.send({
    command: ChatCommand.SendMessage,
    data: { chatId, message: { id: crypto.randomUUID(), text } },
  });
  await settle();
};

const finish = () =>
  daemon.runtime.session.events.next({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Completed },
  });

const runOf = (chatId: string) => daemon.store.findChat(chatId)!.latestRun;
const deliveriesIn = (chatId: string) =>
  daemon.store
    .listItems(chatId, null)
    .items.flatMap((item) =>
      item.kind === ChatItemKind.Message && 'delivery' in item
        ? [item.delivery]
        : [],
    );

/** Обновление закрывает свободную сессию и не даёт открыть новую. */
const startUpdate = () => {
  const updated = Promise.withResolvers<void>();
  const { runtime } = daemon;
  runtime.updated = updated.promise;
  runtime.openWith = () => Promise.reject(new RuntimeUpdating());
  return {
    closeIdle: () => runtime.session.events.complete(),
    finish: async () => {
      runtime.openWith = null;
      updated.resolve();
      await settle();
    },
  };
};

it('holds a message during an update and passes it to the same session after', async () => {
  const chatId = await createChat();
  finish();
  const before = daemon.runtime.session;
  const update = startUpdate();
  update.closeIdle();
  expect(runOf(chatId).status).toBe(RunStatus.Completed);

  await say(chatId, 'Second');
  await say(chatId, 'Third');
  expect(deliveriesIn(chatId)).toEqual([
    MessageDelivery.Delivered,
    MessageDelivery.Pending,
    MessageDelivery.Pending,
  ]);

  await update.finish();
  expect(daemon.runtime.opened.at(-1)?.sessionId).toBe(before.id);
  expect(daemon.runtime.session.sent).toEqual(['Second', 'Third']);
  expect(before.sent).toEqual(['First']);
  expect(runOf(chatId).status).toBe(RunStatus.Running);
  expect(deliveriesIn(chatId)).not.toContain(MessageDelivery.Pending);
});

it('passes a message that met the very start of an update only once', async () => {
  const chatId = await createChat();
  finish();
  const { session } = daemon.runtime;
  const update = startUpdate();
  session.send = () => Promise.reject(new RuntimeUpdating());

  await say(chatId, 'Second');
  expect(deliveriesIn(chatId).at(-1)).toBe(MessageDelivery.Pending);
  expect(session.isClosed).toBe(true);

  await update.finish();
  expect(daemon.runtime.session.sent).toEqual(['Second']);
});

it('starts a new chat after the update', async () => {
  const update = startUpdate();
  const chatId = await createChat();
  expect(runOf(chatId).status).toBe(RunStatus.Running);

  await update.finish();
  expect(daemon.runtime.session.sent).toEqual(['First']);
});

it('does not pass a message that the user stopped during the update', async () => {
  const chatId = await createChat();
  finish();
  const update = startUpdate();
  update.closeIdle();
  await say(chatId, 'Second');

  client.send({
    command: ChatCommand.StopRun,
    data: { runId: runOf(chatId).id },
  });
  expect(runOf(chatId).status).toBe(RunStatus.Cancelled);
  await update.finish();
  expect(daemon.runtime.sessions).toHaveLength(1);

  await say(chatId, 'Third');
  expect(daemon.runtime.session.sent).toEqual(['Third']);
});

it('does not lose a message when the daemon stops during an update', async () => {
  const chatId = await createChat();
  finish();
  startUpdate().closeIdle();
  await say(chatId, 'Second');
  daemon.crash();

  daemon = new TestDaemon(path);
  client = daemon.openClient();
  expect(deliveriesIn(chatId).at(-1)).toBe(MessageDelivery.Undelivered);
  client.send({
    command: ChatCommand.ContinueRun,
    data: { runId: runOf(chatId).id },
  });
  await settle();

  expect(daemon.runtime.session.sent).toEqual(['Second']);
});

it('opens the session again when the settings of the agent have changed', async () => {
  const chatId = await createChat();
  finish();
  const { session } = daemon.runtime;
  session.isOutdated = true;

  await say(chatId, 'Second');

  expect(session.isClosed).toBe(true);
  expect(daemon.runtime.opened.at(-1)?.sessionId).toBe(session.id);
  expect(daemon.runtime.session.sent).toEqual(['Second']);
  expect(daemon.store.listItems(chatId, null).items).toHaveLength(2);
});

it('stops the background work of an outdated session and tells about it', async () => {
  const chatId = await createChat();
  finish();
  const { session } = daemon.runtime;
  session.isFree = false;
  session.events.next({
    type: AgentEventType.Action,
    actionId: 'server',
    title: 'pnpm dev',
    status: ActionStatus.Running,
  });
  session.events.next({
    type: AgentEventType.ApprovalRequested,
    approvalId: 'a',
    title: 'Write a file',
    description: null,
    options: [{ id: 'yes', kind: ApprovalOptionKind.Approve, name: 'Yes' }],
  });
  session.events.next({
    type: AgentEventType.QuestionsAsked,
    formId: 'q',
    questions: [
      {
        id: 'scope',
        header: null,
        text: 'What should I check?',
        options: [],
        multiSelect: false,
        allowsOwnAnswer: true,
      },
    ],
  });
  session.isOutdated = true;

  await say(chatId, 'Second');

  expect(session.isClosed).toBe(true);
  expect(session.sent).toEqual(['First']);
  expect(daemon.runtime.opened.at(-1)?.sessionId).toBe(session.id);
  expect(daemon.runtime.session.sent).toEqual(['Second']);
  const { items } = daemon.store.listItems(chatId, null);
  expect(
    items.map((item) => [item.kind, 'status' in item && item.status]),
  ).toMatchObject([
    [ChatItemKind.Message, false],
    [ChatItemKind.Action, ActionStatus.Cancelled],
    [ChatItemKind.Approval, ApprovalStatus.Expired],
    [ChatItemKind.QuestionForm, QuestionFormStatus.Skipped],
    [ChatItemKind.Message, false],
    [ChatItemKind.WorkStopped, false],
  ]);
  finish();
  expect(runOf(chatId).status).toBe(RunStatus.Completed);
});

it('closes an unfinished reply of the background together with the session', async () => {
  const chatId = await createChat();
  finish();
  const { session } = daemon.runtime;
  session.isFree = false;
  session.events.next({
    type: AgentEventType.MessageChunk,
    messageId: 'a',
    text: 'Still check',
  });
  session.events.next({
    type: AgentEventType.MessageChunk,
    messageId: 'a',
    text: 'ing',
  });
  session.isOutdated = true;

  await say(chatId, 'Second');

  expect(daemon.store.listItems(chatId, null).items).toMatchObject([
    {},
    { status: MessageStatus.Unfinished, text: 'Still checking' },
    { text: 'Second' },
    { kind: ChatItemKind.WorkStopped },
  ]);
  expect(daemon.openClient().of(ChatEvent.MessageChunk)).toEqual([]);
});

it('remembers after a restart which instructions and memory the agent has got', async () => {
  const chatId = await createChat();
  daemon.runtime.session.instructionsHash = 'new';
  daemon.runtime.session.memoryHash = 'noted';
  await say(chatId, 'Second');
  finish();
  daemon.crash();

  daemon = new TestDaemon(path);
  client = daemon.openClient();
  await say(chatId, 'Third');

  expect(daemon.runtime.session.instructionsHash).toBe('new');
  expect(daemon.runtime.session.memoryHash).toBe('noted');
});

it('remembers after a restart that the agent has forgotten its instructions', async () => {
  const chatId = await createChat();
  const { session } = daemon.runtime;
  session.instructionsHash = 'known';
  await say(chatId, 'Second');
  finish();
  session.instructionsHash = null;
  session.events.next({ type: AgentEventType.InstructionsForgotten });
  daemon.crash();

  daemon = new TestDaemon(path);
  client = daemon.openClient();
  await say(chatId, 'Third');

  expect(daemon.runtime.session.instructionsHash).toBeNull();
});

it('remembers processes left by a session that was closed for an update', async () => {
  await createChat();
  finish();
  daemon.runtime.session.close = () => Promise.reject(new Error('still alive'));
  daemon.runtime.session.events.complete();

  expect(await daemon.deleteAgentChats.execute(agentId)).toEqual({
    areProcessesEnded: false,
  });
});
