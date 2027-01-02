import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it } from 'vitest';

import {
  ActionStatus,
  ApprovalOptionKind,
  ChatCommand,
  ChatEvent,
  ChatsErrorCode,
  mainChatIdOf,
  QuestionFormStatus,
  RunStatus,
} from '@murr/contracts/daemon/chats';

import { AgentEventType } from './application/ports/index.js';
import { MIGRATIONS } from './infrastructure/persistence/migrations.js';
import { openDatabase } from './infrastructure/persistence/open-database.js';
import {
  MACHINE_ID,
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

const restart = () => {
  daemon.crash();
  daemon = new TestDaemon(path);
  client = daemon.openClient();
};

const emit = (
  event: Parameters<typeof daemon.runtime.session.events.next>[0],
) => daemon.runtime.session.events.next(event);
const reply = (text: string) =>
  emit({ type: AgentEventType.Message, messageId: text, text });
const finish = (status: 'completed' | 'cancelled' = RunStatus.Completed) =>
  emit({ type: AgentEventType.RunFinished, result: { status } });
const fail = () =>
  emit({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Failed, failureReason: 'No limits left' },
  });

const createChat = async (chatId: string = crypto.randomUUID()) => {
  client.send({
    command: ChatCommand.CreateChat,
    data: {
      chatId,
      agentId,
      message: { id: crypto.randomUUID(), text: 'Fix the build' },
    },
  });
  await settle();
  return chatId;
};
const createDoneChat = async (chatId?: string) => {
  const id = await createChat(chatId);
  reply('Fixed');
  finish();
  return id;
};

const archive = (chatId: string, id?: string, from = client) =>
  from.send({ command: ChatCommand.ArchiveChat, data: { chatId } }, id);
const restore = (chatId: string, id?: string, from = client) =>
  from.send({ command: ChatCommand.RestoreChat, data: { chatId } }, id);
const sendMessage = (chatId: string) =>
  client.send({
    command: ChatCommand.SendMessage,
    data: { chatId, message: { id: crypto.randomUUID(), text: 'And now?' } },
  });
const chatNow = (chatId: string) => daemon.store.findChat(chatId)!;
const isArchived = (chatId: string) => chatNow(chatId).archivedAt !== undefined;
const isArchivedFor = (from: TestClient) =>
  from.of(ChatEvent.ChatChanged).at(-1)?.data.chat.archivedAt !== undefined;

it('archives a finished chat for every client and keeps all of it', async () => {
  const phone = daemon.openClient();
  const chatId = await createDoneChat();
  const before = chatNow(chatId);

  expect(archive(chatId)).toBeNull();

  expect([isArchivedFor(client), isArchivedFor(phone)]).toEqual([true, true]);
  const { archivedAt: _, ...rest } = chatNow(chatId);
  expect(rest).toEqual(before);
  expect(client.loadItems(chatId)).toHaveLength(2);

  expect(restore(chatId, undefined, phone)).toBeNull();
  expect([isArchivedFor(client), isArchivedFor(phone)]).toEqual([false, false]);
  expect(chatNow(chatId)).toEqual(before);
});

it('archives a failed, a stopped and an interrupted chat', async () => {
  const failed = await createChat();
  fail();
  const stopped = await createChat();
  finish(RunStatus.Cancelled);
  const interrupted = await createChat();
  restart();
  expect(chatNow(interrupted).latestRun.status).toBe(RunStatus.Interrupted);

  for (const chatId of [failed, stopped, interrupted]) {
    expect(archive(chatId)).toBeNull();
    expect(isArchived(chatId)).toBe(true);
  }
});

it('stays in the archive after a restart and for clients that were offline', async () => {
  const chatId = await createDoneChat();
  const { cursor } = client;
  client.disconnect();
  archive(chatId, undefined, daemon.openClient());

  client = daemon.openClient(cursor);
  expect(client.of(ChatEvent.Snapshot)).toEqual([]);
  expect(isArchivedFor(client)).toBe(true);

  restart();
  const [snapshot] = client.of(ChatEvent.Snapshot);
  expect(snapshot?.data.chats[0]?.archivedAt).toBe(chatNow(chatId).archivedAt);
  expect(isArchived(chatId)).toBe(true);
});

it('does nothing for a repeat, also a late one', async () => {
  const chatId = await createDoneChat();
  const archiving = crypto.randomUUID();
  const restoring = crypto.randomUUID();
  archive(chatId, archiving);
  const { archivedAt } = chatNow(chatId);
  const changes = () => client.of(ChatEvent.ChatChanged).length;
  const before = changes();

  expect(archive(chatId, archiving)).toBeNull();
  expect(archive(chatId)).toBeNull();
  expect(chatNow(chatId).archivedAt).toBe(archivedAt);
  expect(changes()).toBe(before);

  expect(restore(chatId, restoring)).toBeNull();
  expect(restore(chatId)).toBeNull();
  // Ответ на первую команду потерялся, и клиент прислал её уже после возврата.
  expect(archive(chatId, archiving)).toBeNull();
  expect(isArchived(chatId)).toBe(false);
  expect(changes()).toBe(before + 1);

  archive(chatId);
  expect(restore(chatId, restoring)).toBeNull();
  expect(isArchived(chatId)).toBe(true);
});

it('does not archive the main chat', async () => {
  const chatId = await createDoneChat(mainChatIdOf(agentId));

  expect(archive(chatId)).toBe(ChatsErrorCode.ChatNotArchivable);
  expect(restore(chatId)).toBeNull();
  expect(isArchived(chatId)).toBe(false);
});

it('does not find a chat that does not exist', () => {
  expect(archive(crypto.randomUUID())).toBe(ChatsErrorCode.ChatNotFound);
  expect(restore(crypto.randomUUID())).toBe(ChatsErrorCode.ChatNotFound);
});

it('does not archive a chat while the agent works or has messages to read', async () => {
  const chatId = await createChat();
  expect(archive(chatId)).toBe(ChatsErrorCode.ChatNotArchivable);

  emit({
    type: AgentEventType.ApprovalRequested,
    approvalId: 'approval',
    title: 'Run rm',
    description: null,
    options: [{ id: 'yes', kind: ApprovalOptionKind.Approve, name: 'Yes' }],
  });
  emit({ type: AgentEventType.RunWaiting });
  // Ждёт ответа на запрос и до агента ещё не дошло.
  sendMessage(chatId);
  await settle();

  expect(archive(chatId)).toBe(ChatsErrorCode.ChatNotArchivable);
  expect(daemon.store.listPendingMessages(chatId)).toHaveLength(1);
  expect(daemon.runtime.session.isStopped).toBe(false);
});

it('does not archive a chat whose questions outlived their run', async () => {
  const chatId = await createChat();
  emit({
    type: AgentEventType.QuestionsAsked,
    formId: 'form',
    questions: [
      {
        id: 'scope',
        header: null,
        text: 'Where?',
        options: [],
        multiSelect: false,
        allowsOwnAnswer: true,
      },
    ],
  });
  finish();

  expect(archive(chatId)).toBe(ChatsErrorCode.ChatNotArchivable);
  const [form] = daemon.store.listPendingForms(chatId);
  expect(form?.status).toBe(QuestionFormStatus.Pending);

  emit({ type: AgentEventType.QuestionsClosed, formId: 'form' });
  expect(archive(chatId)).toBeNull();
});

it('restores a chat with a new message, which reaches the agent', async () => {
  const chatId = await createDoneChat();
  archive(chatId);

  expect(sendMessage(chatId)).toBeNull();
  await settle();

  expect(isArchived(chatId)).toBe(false);
  expect(isArchivedFor(client)).toBe(false);
  expect(daemon.runtime.session.sent).toEqual(['Fix the build', 'And now?']);
});

it('restores a failed chat when its work is continued', async () => {
  const chatId = await createChat();
  fail();
  archive(chatId);

  const runId = chatNow(chatId).latestRun.id;
  client.send({ command: ChatCommand.ContinueRun, data: { runId } });

  expect(isArchived(chatId)).toBe(false);
  expect(chatNow(chatId).latestRun.status).toBe(RunStatus.Running);
});

it.each([
  ['a run', () => emit({ type: AgentEventType.RunStarted })],
  ['a message', () => reply('The server is ready')],
  [
    'an action',
    () =>
      emit({
        type: AgentEventType.Action,
        actionId: 'late',
        title: 'pnpm build',
        status: ActionStatus.Completed,
      }),
  ],
])(
  'leaves background work alone and shows %s it brings later',
  async (_, work) => {
    const chatId = await createDoneChat();
    daemon.runtime.session.isFree = false;
    archive(chatId);
    expect(daemon.runtime.session.isStopped).toBe(false);
    expect(daemon.runtime.session.isClosed).toBe(false);

    work();

    expect(isArchived(chatId)).toBe(false);
    expect(isArchivedFor(client)).toBe(false);
  },
);

it('keeps the unread mark and lets an archived chat be read', async () => {
  const chatId = await createDoneChat();
  archive(chatId);
  const { latestAgentMessagePosition, readPosition } = chatNow(chatId);
  expect(latestAgentMessagePosition).toBeGreaterThan(readPosition);

  client.send({
    command: ChatCommand.MarkRead,
    data: { chatId, position: latestAgentMessagePosition },
  });

  expect(chatNow(chatId).readPosition).toBe(latestAgentMessagePosition);
  expect(isArchived(chatId)).toBe(true);
});

it('erases archived chats together with their agent', async () => {
  const chatId = await createDoneChat();
  archive(chatId);

  await daemon.deleteAgentChats.execute(agentId);

  expect(daemon.store.findChat(chatId)).toBeNull();
  const stored = readdirSync(folder)
    .map((file) => readFileSync(join(folder, file), 'utf8'))
    .join();
  expect(stored).not.toContain('Fix the build');
  expect(restore(chatId)).toBe(ChatsErrorCode.ChatNotFound);
});

it('opens a database made before the archive', () => {
  daemon.crash();
  const old = join(folder, 'old.db');
  const database = openDatabase({
    path: old,
    machineId: MACHINE_ID,
    lock: { isAcquired: true },
    migrations: MIGRATIONS.slice(0, 2),
  });
  const chatId = crypto.randomUUID();
  const runId = crypto.randomUUID();
  const date = new Date().toISOString();
  database.exec(`
    INSERT INTO chat (id, agent_id, title, created_at, updated_at, next_position)
      VALUES ('${chatId}', '${agentId}', 'Old', '${date}', '${date}', 2);
    INSERT INTO run (id, chat_id, position, status, started_at, ended_at)
      VALUES ('${runId}', '${chatId}', 0, 'completed', '${date}', '${date}');
    INSERT INTO item (id, chat_id, run_id, position, kind, status, created_at, author, text)
      VALUES ('${crypto.randomUUID()}', '${chatId}', '${runId}', 1, 'message', 'delivered', '${date}', 'account', 'Kept');
  `);
  database.close();

  daemon = new TestDaemon(old);
  client = daemon.openClient();

  expect(client.of(ChatEvent.Snapshot)[0]?.data.chats[0]).not.toHaveProperty(
    'archivedAt',
  );
  expect(client.loadItems(chatId)).toMatchObject([{ text: 'Kept' }]);
  expect(archive(chatId)).toBeNull();
  expect(isArchived(chatId)).toBe(true);
});
