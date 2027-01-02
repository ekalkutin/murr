import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  ApprovalOptionKind,
  ChatCommand,
  RunStatus,
} from '@murr/contracts/daemon/chats';
import { RuntimeKind } from '@murr/contracts/server/machines';

import { AgentEventType } from './application/ports/index.js';
import { TestDaemon, type TestClient } from './testing/chats-harness.js';
import type { FakeAgentSession } from './testing/fake-agent-runtime.js';

const MINUTE_MS = 60_000;
let folder: string;
let daemon: TestDaemon;
let client: TestClient;

const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'Date',
    ],
  });
  Logger.overrideLogger(false);
  folder = mkdtempSync(join(tmpdir(), 'murr-chats-'));
  daemon = new TestDaemon(join(folder, 'chats.db'));
  client = daemon.openClient();
});

afterEach(() => {
  vi.useRealTimers();
  daemon.crash();
  rmSync(folder, { recursive: true, force: true });
});

const finish = (session: FakeAgentSession) =>
  session.events.next({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Completed },
  });

/** Чат, в котором агент уже ответил. */
const createIdleChat = async (kind: RuntimeKind = RuntimeKind.Codex) => {
  const chatId = crypto.randomUUID();
  client.send({
    command: ChatCommand.CreateChat,
    data: {
      chatId,
      agentId: crypto.randomUUID(),
      message: { id: crypto.randomUUID(), text: 'First' },
    },
  });
  await wait();
  const { session } = daemon.runtime;
  session.runtimeKind = kind;
  finish(session);
  return { chatId, session };
};

const say = async (chatId: string, text: string) => {
  client.send({
    command: ChatCommand.SendMessage,
    data: { chatId, message: { id: crypto.randomUUID(), text } },
  });
  await wait();
};

it.each([
  [RuntimeKind.Codex, 15],
  [RuntimeKind.ClaudeCode, 55],
])('closes an idle session of %s after %i minutes', async (kind, minutes) => {
  const { chatId, session } = await createIdleChat(kind);

  await wait((minutes - 1) * MINUTE_MS);
  expect(session.isClosed).toBe(false);
  await wait(2 * MINUTE_MS);
  expect(session.isClosed).toBe(true);
  expect(daemon.store.findChat(chatId)?.latestRun.status).toBe(
    RunStatus.Completed,
  );

  await say(chatId, 'Second');
  expect(daemon.runtime.opened.at(-1)?.sessionId).toBe(session.id);
  expect(daemon.runtime.session.sent).toEqual(['Second']);
});

it('counts the time from the last thing that happened', async () => {
  const { chatId, session } = await createIdleChat();
  await wait(14 * MINUTE_MS);
  await say(chatId, 'Second');
  finish(session);

  await wait(14 * MINUTE_MS);

  expect(session.isClosed).toBe(false);
});

it('waits for the word about long work in the background', async () => {
  const { session } = await createIdleChat(RuntimeKind.ClaudeCode);
  session.isFree = false;
  await wait(120 * MINUTE_MS);

  session.isFree = true;
  session.lastActiveAt = Date.now();
  await wait(MINUTE_MS);

  expect(session.isClosed).toBe(false);
});

it.each([
  ['it is closed as idle', () => wait(16 * MINUTE_MS)],
  [
    'its settings change',
    (session: FakeAgentSession) => (session.isOutdated = true),
  ],
])('opens nothing after a stop while %s', async (_, close) => {
  const { chatId, session } = await createIdleChat();
  const closed = Promise.withResolvers<void>();
  session.close = () => closed.promise;
  await close(session);
  await say(chatId, 'Second');

  client.send({
    command: ChatCommand.StopRun,
    data: { runId: daemon.store.findChat(chatId)!.latestRun.id },
  });
  closed.resolve();
  await wait(MINUTE_MS);

  expect(daemon.runtime.opened).toHaveLength(1);
});

it('keeps four idle sessions of a runtime, those used last', async () => {
  const claude = await createIdleChat(RuntimeKind.ClaudeCode);
  const sessions: FakeAgentSession[] = [];
  for (let count = 0; count < 6; count += 1) {
    sessions.push((await createIdleChat()).session);
    await wait(1000);
  }

  await wait(2 * MINUTE_MS);

  expect(sessions.map(({ isClosed }) => isClosed)).toEqual([
    true,
    true,
    false,
    false,
    false,
    false,
  ]);
  expect(claude.session.isClosed).toBe(false);
});

it.each<[string, (session: FakeAgentSession, chatId: string) => unknown]>([
  ['a run', (_, chatId) => say(chatId, 'Second')],
  ['work in the background', (session) => (session.isFree = false)],
  [
    'a question',
    (session) =>
      session.events.next({
        type: AgentEventType.QuestionsAsked,
        formId: 'form',
        questions: [
          {
            id: 'color',
            header: null,
            text: 'Which color?',
            options: [],
            multiSelect: false,
            allowsOwnAnswer: true,
          },
        ],
      }),
  ],
  [
    'an approval',
    (session) =>
      session.events.next({
        type: AgentEventType.ApprovalRequested,
        approvalId: 'approval',
        title: 'rm',
        description: null,
        options: [{ id: 'yes', kind: ApprovalOptionKind.Approve, name: 'Yes' }],
      }),
  ],
])('never closes a session with %s', async (_, keepBusy) => {
  const { chatId, session } = await createIdleChat();
  await keepBusy(session, chatId);

  await wait(24 * 60 * MINUTE_MS);

  expect(session.isClosed).toBe(false);
});

it('opens a session again only after the old one has closed', async () => {
  const { chatId, session } = await createIdleChat();
  const closed = Promise.withResolvers<void>();
  session.close = () => closed.promise;
  await wait(16 * MINUTE_MS);

  await say(chatId, 'Second');
  expect(daemon.runtime.opened).toHaveLength(1);

  closed.resolve();
  await wait();
  expect(daemon.runtime.session.sent).toEqual(['Second']);
});
