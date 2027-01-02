import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { Logger } from '@nestjs/common';
import { NEVER, startWith } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ActionStatus,
  ApprovalOptionKind,
  ChatCommand,
  ChatEvent,
  ChatItemKind,
  ChatsErrorCode,
  MessageDelivery,
  MessageStatus,
  RunFailureCode,
  RunStatus,
} from '@murr/contracts/daemon/chats';

import {
  AgentEventType,
  ChatsNotSaved,
  PermissionsTightened,
  RuntimeSessionNotFound,
  type AgentEvent,
} from './application/ports/index.js';
import { ChatStoreImpl } from './infrastructure/persistence/chat-store.impl.js';
import { TestDaemon, type TestClient } from './testing/chats-harness.js';
import type { FakeAgentSession } from './testing/fake-agent-runtime.js';

const agentId = crypto.randomUUID();
let folder: string;
let path: string;
let daemon: TestDaemon;
let client: TestClient;

/** Заодно выполняет всё, что ждёт в микрозадачах. */
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  Logger.overrideLogger(false);
  folder = mkdtempSync(join(tmpdir(), 'murr-chats-'));
  path = join(folder, 'chats.db');
  daemon = new TestDaemon(path);
  client = daemon.openClient();
});

afterEach(() => {
  vi.restoreAllMocks();
  daemon.crash();
  vi.clearAllTimers();
  vi.useRealTimers();
  rmSync(folder, { recursive: true, force: true });
});

const restart = () => {
  daemon.crash();
  vi.clearAllTimers();
  daemon = new TestDaemon(path);
  client = daemon.openClient();
};
const createChat = async (text = 'Fix the build', agent = agentId) => {
  const chatId = crypto.randomUUID();
  const message = { id: crypto.randomUUID(), text };
  const rejection = client.send({
    command: ChatCommand.CreateChat,
    data: { chatId, agentId: agent, message },
  });
  expect(rejection).toBeNull();
  await wait();
  return chatId;
};
const say = (chatId: string, text: string, id?: string) =>
  client.send(
    {
      command: ChatCommand.SendMessage,
      data: { chatId, message: { id: crypto.randomUUID(), text } },
    },
    id,
  );
const runOf = (chatId: string) => daemon.store.findLatestRun(chatId)!;
const itemsOf = (chatId: string) => daemon.store.listItems(chatId, null).items;
const textsOf = (chatId: string) =>
  itemsOf(chatId).flatMap((item) =>
    item.kind === ChatItemKind.Message
      ? [[item.text, 'delivery' in item ? item.delivery : item.status]]
      : [],
  );
const stopRun = (chatId: string) =>
  client.send({
    command: ChatCommand.StopRun,
    data: { runId: runOf(chatId).id },
  });
const continueRun = (chatId: string) =>
  client.send({
    command: ChatCommand.ContinueRun,
    data: { runId: runOf(chatId).id },
  });
const emit = (event: AgentEvent, session = daemon.runtime.session) =>
  session.events.next(event);
const write = (text: string, messageId = 'answer') =>
  emit({ type: AgentEventType.MessageChunk, messageId, text });
const reply = (text: string, messageId = text) =>
  emit({ type: AgentEventType.Message, messageId, text });
const finish = () =>
  emit({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Completed },
  });
const act = (status: ActionStatus) =>
  emit({ type: AgentEventType.Action, actionId: 'a', title: 'ls', status });
const requestApproval = () =>
  emit({
    type: AgentEventType.ApprovalRequested,
    approvalId: 'a',
    title: 'Run rm',
    description: null,
    options: [{ id: 'yes', kind: ApprovalOptionKind.Approve, name: 'Yes' }],
  });
const breakDisk = (
  error: Error = new ChatsNotSaved(false, new Error('full')),
) =>
  vi.spyOn(daemon.store, 'write').mockImplementation(() => {
    throw error;
  });
const openWith = (change: (session: FakeAgentSession) => void) => {
  daemon.runtime.openWith = async (session) => {
    change(session);
    daemon.runtime.sessions.push(session);
    return session;
  };
};

it('keeps what could not be saved and opens no new session until it is', async () => {
  const chatId = await createChat();
  write('Long ');
  write('answer');
  const sent = Promise.withResolvers<void>();
  const { session } = daemon.runtime;
  session.send = () => sent.promise;
  say(chatId, 'And the tests');
  await wait();

  const disk = breakDisk();
  reply('Ready', 'another');
  sent.resolve();
  await wait(60_000);
  expect(session.isClosed).toBe(true);
  expect(say(chatId, 'Hello?')).toBe(ChatsErrorCode.StorageFailed);

  disk.mockRestore();
  await wait(5000);
  expect(runOf(chatId)).toMatchObject({
    status: RunStatus.Failed,
    failureReason: 'full',
  });
  expect(textsOf(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Delivered],
    ['Long answer', MessageStatus.Unfinished],
    ['And the tests', MessageDelivery.Unknown],
    ['Ready', MessageStatus.Completed],
  ]);

  say(chatId, 'Go on');
  await wait();
  expect(daemon.runtime.sessions).toHaveLength(2);
  expect(daemon.runtime.session.sent).toEqual(['Go on']);
});

it('saves the outcome before the next command of the chat', async () => {
  const chatId = await createChat();
  const disk = breakDisk();
  reply('Ready');
  disk.mockRestore();

  expect(say(chatId, 'Go on')).toBeNull();
  await wait();

  expect(textsOf(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Delivered],
    ['Ready', MessageStatus.Completed],
    ['Go on', MessageDelivery.Delivered],
  ]);
});

it('gives up a change the store never accepts and frees the chat', async () => {
  const chatId = await createChat();
  vi.spyOn(daemon.store, 'addItem').mockImplementationOnce(() => {
    throw new Error('constraint failed');
  });
  const disk = breakDisk(new Error('constraint failed'));
  reply('Broken');
  await wait(60_000);
  disk.mockRestore();
  vi.mocked(daemon.store.addItem).mockRestore();

  say(chatId, 'Go on');
  await wait();
  expect(daemon.runtime.session.sent).toEqual(['Go on']);
});

it('never gives up the outcome that closes a run', async () => {
  const chatId = await createChat();
  const disk = breakDisk(new Error('constraint failed'));
  finish();
  await wait(60_000);
  expect(runOf(chatId).status).toBe(RunStatus.Running);

  disk.mockRestore();
  await wait(5000);
  expect(runOf(chatId).status).toBe(RunStatus.Failed);
});

it('closes the run when the database is busy first and broken later', async () => {
  const chatId = await createChat();
  const busy = breakDisk(new ChatsNotSaved(true, new Error('locked')));
  finish();
  busy.mockRestore();
  const disk = breakDisk(new Error('constraint failed'));
  await wait(60_000);

  disk.mockRestore();
  await wait(5000);
  expect(runOf(chatId).status).toBe(RunStatus.Failed);
});

it('accepts clients only after it has interrupted the work of the last start', async () => {
  const chatId = await createChat();
  daemon.crash();
  const disk = vi
    .spyOn(ChatStoreImpl.prototype, 'write')
    .mockImplementation(() => {
      throw new ChatsNotSaved(false, new Error('full'));
    });
  daemon = new TestDaemon(path);
  let isStarted = false;
  void daemon.started.then(() => (isStarted = true));

  await wait(60_000);
  expect(isStarted).toBe(false);
  expect(() => daemon.openClient()).toThrow('Start chats');

  disk.mockRestore();
  await wait(1000);
  expect(isStarted).toBe(true);
  expect(runOf(chatId).status).toBe(RunStatus.Interrupted);
  daemon.openClient();
});

it('tries again when only some of the work could be interrupted', async () => {
  const chatIds = [await createChat(), await createChat()];
  daemon.crash();
  const { write: save } = ChatStoreImpl.prototype;
  let writes = 0;
  const disk = vi
    .spyOn(ChatStoreImpl.prototype, 'write')
    .mockImplementation(function (this: ChatStoreImpl, work) {
      writes += 1;
      if (writes > 1) throw new ChatsNotSaved(true, new Error('locked'));
      return save.call(this, work) as never;
    });
  daemon = new TestDaemon(path);
  expect(daemon.startChats.isReady).toBe(false);

  disk.mockRestore();
  await wait(1000);

  expect(daemon.startChats.isReady).toBe(true);
  expect(chatIds.map((id) => runOf(id).status)).toEqual([
    RunStatus.Interrupted,
    RunStatus.Interrupted,
  ]);
});

it('starts when one chat cannot be interrupted', async () => {
  const damaged = await createChat('Damaged');
  const kept = await createChat('Kept');
  const other = new DatabaseSync(path);
  other.exec(`CREATE TRIGGER broken BEFORE UPDATE ON run
    WHEN OLD.chat_id = '${damaged}'
    BEGIN SELECT RAISE(ABORT, 'damaged'); END`);
  other.close();

  restart();

  expect(runOf(kept).status).toBe(RunStatus.Interrupted);
  expect(runOf(damaged).status).toBe(RunStatus.Running);
});

it('keeps the agent working while another program holds the database', async () => {
  const chatId = await createChat();
  const other = new DatabaseSync(path);
  other.exec('BEGIN IMMEDIATE');

  const startedAt = performance.now();
  write('Hel');
  write('lo');
  reply('Done');
  finish();
  expect(performance.now() - startedAt).toBeLessThan(1000);
  await wait(3000);
  expect(say(chatId, 'Wait')).toBe(ChatsErrorCode.StorageFailed);
  expect(daemon.runtime.session.isClosed).toBe(false);

  other.exec('ROLLBACK');
  other.close();
  await wait(5000);
  expect(textsOf(chatId).slice(1)).toEqual([
    ['Hello', MessageStatus.Completed],
    ['Done', MessageStatus.Completed],
  ]);
  expect(runOf(chatId).status).toBe(RunStatus.Completed);
  expect(daemon.runtime.session.isClosed).toBe(false);
});

it('leaves the chats working when deleting them fails', async () => {
  const remove = () => daemon.deleteAgentChats.execute(agentId);
  const chatId = await createChat();
  write('Hello');
  const { session } = daemon.runtime;
  const disk = breakDisk();
  await expect(remove()).rejects.toThrow('full');
  disk.mockRestore();

  expect(session.isClosed).toBe(false);
  reply('Hello world', 'answer');
  expect(textsOf(chatId).at(-1)).toEqual([
    'Hello world',
    MessageStatus.Completed,
  ]);

  await remove();
  expect(session.isClosed).toBe(true);
  expect(daemon.store.findChat(chatId)).toBeNull();
});

it('lets other agents be deleted when a chat of one is damaged', async () => {
  const damaged = await createChat('Damaged');
  const otherId = crypto.randomUUID();
  client.send({
    command: ChatCommand.CreateChat,
    data: {
      chatId: crypto.randomUUID(),
      agentId: otherId,
      message: { id: crypto.randomUUID(), text: 'Secret plan' },
    },
  });
  await wait();
  const database = new DatabaseSync(path);
  database.exec(`CREATE TRIGGER broken BEFORE DELETE ON item
    WHEN old.chat_id = '${damaged}'
    BEGIN SELECT RAISE(ABORT, 'malformed'); END`);
  const remove = (id: string) => daemon.deleteAgentChats.execute(id);
  const left = () => database.prepare('SELECT id FROM chat').all();

  await expect(remove(agentId)).rejects.toThrow('could not be erased');
  await expect(remove(otherId)).resolves.toEqual({ areProcessesEnded: true });
  expect(left()).toEqual([{ id: damaged }]);

  writeFileSync(`${path}.backup`, 'made by a migration in the meantime');
  database.exec('DROP TRIGGER broken');
  await remove(agentId);
  expect(left()).toEqual([]);
  expect(existsSync(`${path}.backup`)).toBe(false);
  database.close();
});

it('finishes deleting only after every process of the chat is gone', async () => {
  const chatId = await createChat();
  const oldClosed = Promise.withResolvers<void>();
  const old = daemon.runtime.session;
  old.close = () => oldClosed.promise;
  old.events.error(new Error('crashed'));
  say(chatId, 'Again');
  await wait();

  let isDeleted = false;
  const deleting = daemon.deleteAgentChats.execute(agentId).then((result) => {
    isDeleted = true;
    return result;
  });
  await wait();
  expect(daemon.store.findChat(chatId)).toBeNull();
  expect(isDeleted).toBe(false);

  oldClosed.resolve();
  expect(await deleting).toEqual({ areProcessesEnded: true });
});

it.each([
  ['hangs', () => new Promise<void>(() => {})],
  ['fails', () => Promise.reject(new Error('still running'))],
])(
  'tells that processes may be left when closing the runtime %s',
  async (_, close) => {
    await createChat();
    daemon.runtime.session.close = close;
    const deleting = daemon.deleteAgentChats.execute(agentId);
    await wait(12_000);
    expect(await deleting).toEqual({ areProcessesEnded: false });
  },
);

it('remembers that an earlier session of a deleted chat has left processes', async () => {
  const chatId = await createChat();
  const old = daemon.runtime.session;
  old.close = () => Promise.reject(new Error('still running'));
  old.events.error(new Error('crashed'));
  await wait();
  say(chatId, 'Again');
  await wait();

  const deleteOther = () =>
    daemon.deleteAgentChats.execute(crypto.randomUUID());
  expect(await deleteOther()).toEqual({ areProcessesEnded: true });
  expect(await daemon.deleteAgentChats.execute(agentId)).toEqual({
    areProcessesEnded: false,
  });
});

it('keeps nothing unsaved of a deleted chat', async () => {
  await createChat();
  const disk = breakDisk();
  reply('Secret');
  disk.mockRestore();

  await daemon.deleteAgentChats.execute(agentId);
  await wait(10_000);

  expect(
    readdirSync(folder)
      .map((file) => readFileSync(join(folder, file), 'utf8'))
      .join(),
  ).not.toContain('Secret');
});

it('keeps the answer of an earlier run when the runtime repeats its ids', async () => {
  const chatId = await createChat();
  reply('One', 'item_0');
  finish();
  say(chatId, 'Next');
  await wait();
  reply('Two', 'item_0');
  write('Three', 'item_1');
  finish();
  say(chatId, 'Next');
  await wait();
  write('Fo', 'item_1');
  write('ur', 'item_1');
  finish();

  expect(textsOf(chatId).map(([text]) => text)).toEqual([
    'Fix the build',
    'One',
    'Next',
    'Two',
    'Three',
    'Next',
    'Four',
  ]);
});

it('does not reopen an action that reports after its run is over', async () => {
  const chatId = await createChat();
  act(ActionStatus.Running);
  emit({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Cancelled },
  });

  act(ActionStatus.Running);

  expect(itemsOf(chatId).slice(1)).toMatchObject([
    { status: ActionStatus.Cancelled },
  ]);
});

it('still asks to continue the work after the daemon has crashed twice', async () => {
  const chatId = await createChat();
  act(ActionStatus.Running);
  requestApproval();
  say(chatId, 'And the tests');
  restart();
  daemon.runtime.openWith = () => new Promise(() => {});
  continueRun(chatId);
  await wait();
  restart();

  expect(continueRun(chatId)).toBeNull();
  await wait();

  expect(daemon.runtime.session.sent).toEqual([
    expect.stringContaining('interrupted'),
    'And the tests',
  ]);
});

const loseSession = () => {
  daemon.runtime.openWith = async (session) => {
    if (daemon.runtime.opened.at(-1)?.sessionId)
      throw new RuntimeSessionNotFound('not found');
    daemon.runtime.sessions.push(session);
    return session;
  };
};

describe('when stricter permissions have stopped the agent', () => {
  const tighten = async () => {
    daemon.runtime.session.events.error(new PermissionsTightened('mode'));
    await wait();
  };

  it('explains it with a code instead of an error', async () => {
    const chatId = await createChat();
    await tighten();

    expect(runOf(chatId)).toMatchObject({
      status: RunStatus.Failed,
      failureReason: null,
      failureCode: RunFailureCode.PermissionsTightened,
    });
    expect(itemsOf(chatId)).toHaveLength(1);
  });

  it('tells in the chat that work in the background has stopped', async () => {
    const chatId = await createChat();
    daemon.runtime.session.events.next({
      type: AgentEventType.RunFinished,
      result: { status: RunStatus.Completed },
    });
    daemon.runtime.session.isFree = false;
    await wait();
    await tighten();

    expect(runOf(chatId).status).toBe(RunStatus.Completed);
    expect(itemsOf(chatId).at(-1)).toMatchObject({
      kind: ChatItemKind.WorkStopped,
      runId: runOf(chatId).id,
    });
  });

  it('says nothing when there was nothing to stop', async () => {
    const chatId = await createChat();
    reply('Done');
    finish();
    await tighten();

    expect(itemsOf(chatId)).toHaveLength(2);
  });
});

it('goes on in a new session with a digest when the runtime lost the old one', async () => {
  const chatId = await createChat();
  reply('Fixed');
  requestApproval();
  say(chatId, 'Delete the branch');
  restart();
  expect(textsOf(chatId).at(-1)).toEqual([
    'Delete the branch',
    MessageDelivery.Undelivered,
  ]);

  loseSession();
  say(chatId, 'And the tests');
  await wait();

  const [sent] = daemon.runtime.session.sent;
  expect(daemon.runtime.session.sent).toHaveLength(1);
  expect(sent).toMatch(/User: Fix the build\nYou: Fixed\n[^]*And the tests$/);
  expect(sent).not.toContain('Delete the branch');
  expect(itemsOf(chatId).slice(-2)).toMatchObject([
    { text: 'And the tests', delivery: MessageDelivery.Delivered },
    { kind: ChatItemKind.SessionLost, runId: runOf(chatId).id },
  ]);
  expect(client.of(ChatEvent.ItemChanged)).toContainEqual(
    expect.objectContaining({
      data: expect.objectContaining({
        item: expect.objectContaining({ kind: ChatItemKind.SessionLost }),
      }),
    }),
  );

  say(chatId, 'Thanks');
  await wait();
  expect(daemon.runtime.session.sent.at(-1)).toBe('Thanks');
});

it('passes the digest again when the first attempt in a new session fails', async () => {
  const chatId = await createChat();
  restart();
  daemon.runtime.openWith = async (session) => {
    if (daemon.runtime.opened.at(-1)?.sessionId)
      throw new RuntimeSessionNotFound('not found');
    session.send = () => Promise.reject(new Error('crashed'));
    return session;
  };
  say(chatId, 'Delete the branch');
  await wait();
  expect(textsOf(chatId).at(-1)?.[1]).toBe(MessageDelivery.Unknown);

  daemon.runtime.openWith = null;
  say(chatId, 'And the tests');
  await wait();

  expect(daemon.runtime.opened.at(-1)?.sessionId).toBeNull();
  const [sent] = daemon.runtime.session.sent;
  expect(sent).toContain('User: Fix the build');
  expect(sent).not.toContain('Delete the branch');
  expect(
    itemsOf(chatId).filter(({ kind }) => kind === ChatItemKind.SessionLost),
  ).toHaveLength(1);
});

it('keeps the session when opening it fails for any other reason', async () => {
  const chatId = await createChat();
  daemon.runtime.session.events.error(new Error('crashed'));
  daemon.runtime.openWith = () => Promise.reject(new Error('Signed out'));
  say(chatId, 'Again');
  await wait();
  expect(runOf(chatId).status).toBe(RunStatus.Failed);

  daemon.runtime.openWith = null;
  continueRun(chatId);
  await wait();

  expect(daemon.runtime.opened.map(({ sessionId }) => sessionId)).toEqual([
    null,
    'native-1',
    'native-1',
  ]);
  expect(daemon.runtime.session.sent.at(-1)).toBe('Again');
  expect(itemsOf(chatId).map(({ kind }) => kind)).not.toContain(
    ChatItemKind.SessionLost,
  );
});

it('does not remember a session that has got nothing', async () => {
  openWith((session) => (session.send = () => Promise.reject(new Error('no'))));
  const chatId = await createChat();
  expect(daemon.store.findRuntimeSession(chatId)).toBeNull();

  openWith(() => {});
  say(chatId, 'Again');
  await wait();
  expect(daemon.runtime.opened.at(-1)?.sessionId).toBeNull();
  expect(daemon.store.findRuntimeSession(chatId)?.id).toBe(
    daemon.runtime.session.id,
  );
});

it('returns to the session of an agent that worked before sending failed', async () => {
  openWith((session) => {
    session.send = async () => {
      session.events.next({
        type: AgentEventType.Message,
        messageId: 'a',
        text: 'Started',
      });
      throw new Error('closed');
    };
  });
  const chatId = await createChat();
  expect(daemon.store.findRuntimeSession(chatId)?.id).toBe('native-1');

  openWith(() => {});
  say(chatId, 'Again');
  await wait();
  expect(daemon.runtime.opened.at(-1)?.sessionId).toBe('native-1');
});

it('does not save a session for events that came before any message', async () => {
  openWith((session) => {
    session.send = () => Promise.reject(new Error('closed'));
    Object.assign(session, {
      events: NEVER.pipe(startWith({ type: AgentEventType.RunResumed })),
    });
  });
  const chatId = await createChat();
  expect(daemon.store.findRuntimeSession(chatId)).toBeNull();
});

it('treats the session as lost when the agent worked but its id is unknown', async () => {
  const chatId = await createChat();
  reply('Fixed');
  const other = new DatabaseSync(path);
  other.exec('UPDATE chat SET runtime_session_id = NULL');
  other.close();
  restart();

  say(chatId, 'And the tests');
  await wait();

  expect(daemon.runtime.opened).toEqual([{ agentId, sessionId: null }]);
  expect(daemon.runtime.session.sent[0]).toMatch(
    /User: Fix the build\nYou: Fixed\n[^]*And the tests$/,
  );
  expect(itemsOf(chatId).at(-1)?.kind).toBe(ChatItemKind.SessionLost);
});

it('tells a new session the task after hundreds of actions', async () => {
  const chatId = await createChat('Fix the build');
  for (let index = 0; index < 500; index += 1)
    emit({
      type: AgentEventType.Action,
      actionId: `${index}`,
      title: `step ${index}`,
      status: ActionStatus.Completed,
    });
  restart();
  loseSession();
  say(chatId, 'And the tests');
  await wait();

  const [sent] = daemon.runtime.session.sent;
  expect(sent).toContain('User: Fix the build');
  expect(sent).toContain('step 499');
  expect(sent).not.toContain('step 300');
  expect(sent).toContain('omitted');
});

it('tells a new session the first and the last request after a long reply', async () => {
  const chatId = await createChat('Fix the build');
  say(chatId, 'And the tests');
  await wait();
  for (let index = 0; index < 250; index += 1) reply(`part ${index}`);
  restart();
  loseSession();
  say(chatId, 'Thanks');
  await wait();

  const [sent] = daemon.runtime.session.sent;
  expect(sent).toContain('User: Fix the build');
  expect(sent).toContain('User: And the tests');
  expect(sent).toContain('part 249');
  expect(sent).not.toContain('part 40\n');
  expect(sent).toContain('omitted');
});

it('rejects another command with the id of an earlier one', async () => {
  const chatId = await createChat();
  const id = crypto.randomUUID();

  expect(say(chatId, 'One', id)).toBeNull();
  expect(say(chatId, 'Two', id)).toBe(ChatsErrorCode.IdTaken);

  expect(textsOf(chatId).map(([text]) => text)).toEqual([
    'Fix the build',
    'One',
  ]);
});

it('does not send an unknown message again for a late repeat', async () => {
  openWith((session) => (session.send = () => Promise.reject(new Error('no'))));
  const chatId = await createChat();
  const [message] = itemsOf(chatId);
  const resend = {
    command: ChatCommand.ResendMessage,
    data: {
      messageId: message!.id,
      runId: message!.runId,
      delivery: MessageDelivery.Unknown,
    },
  } as const;

  expect(client.send(resend)).toBeNull();
  await wait();
  expect(textsOf(chatId)[0]?.[1]).toBe(MessageDelivery.Unknown);
  expect(client.send(resend)).toBe(ChatsErrorCode.MessageDeliveryChanged);
});

it('saves the end of a reply when the agent goes quiet', async () => {
  const chatId = await createChat();
  write('first ');
  await wait(4000);
  write('second');
  await wait(5000);

  restart();

  expect(textsOf(chatId).at(-1)).toEqual([
    'first second',
    MessageStatus.Unfinished,
  ]);
});

it('saves everything and interrupts the work when the daemon shuts down', async () => {
  const chatId = await createChat();
  const { session } = daemon.runtime;
  write('Almost ');
  write('ready');

  const closed = Promise.withResolvers<void>();
  session.close = () => closed.promise;
  const stopping = daemon.shutDownChats.execute();
  expect(textsOf(chatId).at(-1)).toEqual([
    'Almost ready',
    MessageStatus.Unfinished,
  ]);
  expect(runOf(chatId)).toMatchObject({
    status: RunStatus.Interrupted,
    endedAt: expect.any(String),
  });
  closed.resolve();
  await stopping;

  restart();
  expect(daemon.runtime.opened).toEqual([]);
});

it('shuts down even if the disk is full', async () => {
  await createChat();
  breakDisk();
  const stopping = daemon.shutDownChats.execute();

  await wait(15_000);
  await stopping;
});

it('stops again after the message that was on its way has arrived', async () => {
  const sent = Promise.withResolvers<void>();
  const stops: string[] = [];
  openWith((session) => {
    session.send = () => sent.promise.then(() => void stops.push('sent'));
    session.stop = async () => void stops.push('stop');
  });
  const chatId = await createChat();

  stopRun(chatId);
  sent.resolve();
  await wait();
  expect(stops).toEqual(['stop', 'sent', 'stop']);

  emit({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Cancelled },
  });
  await wait(60_000);
  expect(runOf(chatId).status).toBe(RunStatus.Cancelled);
  expect(daemon.runtime.session.isClosed).toBe(false);
});

it('does not go back to stopped work when a message on its way is sent again', async () => {
  const chatId = await createChat();
  act(ActionStatus.Running);
  const { session } = daemon.runtime;
  const sent = Promise.withResolvers<void>();
  session.send = () => sent.promise;
  session.stop = async () => sent.reject(new Error('cancelled'));
  say(chatId, 'And the tests');
  await wait();

  stopRun(chatId);
  await wait();
  expect(runOf(chatId).status).toBe(RunStatus.Cancelled);

  const message = itemsOf(chatId).at(-1)!;
  client.send({
    command: ChatCommand.ResendMessage,
    data: {
      messageId: message.id,
      runId: message.runId,
      delivery: MessageDelivery.Unknown,
    },
  });
  await wait();
  expect(daemon.runtime.session).not.toBe(session);
  expect(daemon.runtime.session.sent).toEqual(['And the tests']);
});

it('closes the session of an agent that does not stop', async () => {
  const chatId = await createChat();
  stopRun(chatId);
  await wait(10_000);

  expect(runOf(chatId).status).toBe(RunStatus.Cancelled);
  expect(daemon.runtime.session.isClosed).toBe(true);
});

it('ends a runtime that hangs while closing and goes on', async () => {
  const chatId = await createChat();
  const { session, signal } = daemon.runtime;
  session.close = () => new Promise(() => {});
  session.events.error(new Error('crashed'));
  say(chatId, 'Again');
  await wait(9000);
  expect(signal?.aborted).toBe(false);
  expect(daemon.runtime.sessions).toHaveLength(1);

  await wait(3000);
  expect(signal?.aborted).toBe(true);
  expect(daemon.runtime.session.sent).toEqual(['Again']);
});

it('shows the other chats when one is damaged', async () => {
  const damaged = await createChat('Damaged');
  const kept = await createChat('Kept');
  const { cursor } = client;
  const other = new DatabaseSync(path);
  other.prepare('DELETE FROM run WHERE chat_id = ?').run(damaged);
  other.exec('PRAGMA user_version');
  other.close();

  const chatIds = () =>
    daemon
      .openClient()
      .of(ChatEvent.Snapshot)
      .at(-1)!
      .data.chats.map(({ id }) => id);
  expect(chatIds()).toEqual([kept]);
  expect(daemon.openClient({ ...cursor, seq: 0 }).events.at(-1)?.event).toBe(
    ChatEvent.CommandAccepted,
  );

  restart();
  expect(chatIds()).toEqual([kept]);
});

const storedBytes = () =>
  readdirSync(folder)
    .map((file) => readFileSync(join(folder, file), 'utf8'))
    .join();

const nextPortion = () => new Promise(setImmediate);
const fillChat = (chatId: string, count: number) => {
  const other = new DatabaseSync(path);
  other.exec(`
    PRAGMA secure_delete = ON;
    WITH RECURSIVE number (n) AS (
      SELECT 1 UNION ALL SELECT n + 1 FROM number WHERE n < ${count}
    )
    INSERT INTO item (id, chat_id, run_id, position, kind, status, created_at, title)
      SELECT '${chatId}-' || n, chat_id, id, 1000 + n, 'action', 'completed',
        started_at, 'Secret step ' || n || printf('%1000s', '')
      FROM run, number WHERE chat_id = '${chatId}'`);
  other.close();
};
const countItems = () => {
  const other = new DatabaseSync(path);
  const row = other.prepare('SELECT count(*) AS count FROM item').get();
  other.close();
  return Number(row?.count);
};

it('hides a deleted chat at once, erases it in portions and goes on after a restart', async () => {
  const chatId = await createChat();
  const kept = await createChat('Kept', crypto.randomUUID());
  const runId = runOf(chatId).id;
  const itemId = itemsOf(chatId)[0]!.id;
  const { cursor } = client;
  fillChat(chatId, 20_000);

  const deleting = daemon.deleteAgentChats.execute(agentId);
  const stopped = expect(deleting).rejects.toThrow('stopped');
  await nextPortion();
  expect(client.of(ChatEvent.ChatDeleted)).toHaveLength(1);
  expect(countItems()).toBeGreaterThan(10);

  const expectHidden = () => {
    expect(daemon.store.findChat(chatId)).toBeNull();
    expect(daemon.store.findRun(runId)).toBeNull();
    expect(daemon.store.findLatestRun(chatId)).toBeNull();
    expect(daemon.store.findItem(itemId)).toBeNull();
    expect(daemon.store.findItem(`${chatId}-1`)).toBeNull();
    expect(itemsOf(chatId)).toEqual([]);
    expect(daemon.store.listAgentChatIds(agentId)).toEqual([]);
    expect(daemon.store.listUnsettledChatIds()).not.toContain(chatId);
    expect(daemon.store.isChatIdUsed(chatId)).toBe(true);
    const [snapshot] = daemon.openClient().of(ChatEvent.Snapshot);
    expect(snapshot!.data.chats.map(({ id }) => id)).toEqual([kept]);
  };
  expectHidden();
  const missed = daemon.openClient({ ...cursor, seq: 0 });
  expect(missed.of(ChatEvent.ChatDeleted)).toHaveLength(1);
  expect(
    missed.of(ChatEvent.RunChanged).map(({ data }) => data.run.chatId),
  ).not.toContain(chatId);

  await daemon.shutDownChats.execute();
  await stopped;
  restart();
  expect(countItems()).toBeGreaterThan(10);
  expectHidden();
  await vi.waitUntil(
    () => countItems() === 1 && !storedBytes().includes('Secret step'),
    { timeout: 20_000, interval: 50 },
  );
  expect(textsOf(kept)[0]?.[0]).toBe('Kept');
}, 30_000);

it('waits for an earlier deletion and erases its own chats too', async () => {
  const other = crypto.randomUUID();
  fillChat(await createChat('Secret one'), 500);
  await createChat('Secret two', other);

  const first = daemon.deleteAgentChats.execute(agentId);
  await daemon.deleteAgentChats.execute(other);

  expect(countItems()).toBe(0);
  expect(storedBytes()).not.toContain('Secret');
  await first;
});

it('erases deleted text once another program stops reading', async () => {
  await createChat('Secret plan');
  const other = new DatabaseSync(path);
  other.exec('BEGIN');
  other.prepare('SELECT * FROM chat').all();

  const deleting = daemon.deleteAgentChats.execute(agentId);
  await nextPortion();
  expect(storedBytes()).toContain('Secret plan');

  other.exec('ROLLBACK');
  other.close();
  await wait(5000);
  await deleting;
  expect(storedBytes()).not.toContain('Secret plan');
});

it('deletes the backup together with the chats in it', async () => {
  const backup = `${path}.backup`;
  await createChat();
  writeFileSync(backup, 'chats');

  await daemon.deleteAgentChats.execute(crypto.randomUUID());
  expect(existsSync(backup)).toBe(true);
  await daemon.deleteAgentChats.execute(agentId);
  expect(existsSync(backup)).toBe(false);
});
