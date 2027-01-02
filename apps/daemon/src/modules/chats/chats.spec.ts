import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  ActionStatus,
  ApprovalOptionKind,
  ApprovalStatus,
  ChatCommand,
  chatCommandSchema,
  ChatEvent,
  ChatItemKind,
  CHATS_PROTOCOL_VERSION,
  ChatsErrorCode,
  mainChatIdOf,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  RunStatus,
  type QuestionAnswerDto,
} from '@murr/contracts/daemon/chats';

import { AgentEventType } from './application/ports/index.js';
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
  vi.useRealTimers();
  daemon.crash();
  rmSync(folder, { recursive: true, force: true });
});

const restart = () => {
  daemon.crash();
  daemon = new TestDaemon(path);
};

const createChat = async (text = 'Fix the build', agent = agentId) => {
  const chatId = crypto.randomUUID();
  client.send({
    command: ChatCommand.CreateChat,
    data: {
      chatId,
      agentId: agent,
      message: { id: crypto.randomUUID(), text },
    },
  });
  await settle();
  return chatId;
};

const messageTo = (chatId: string, text: string) => ({
  command: ChatCommand.SendMessage,
  data: { chatId, message: { id: crypto.randomUUID(), text } },
});

const chatNow = (chatId: string) => daemon.store.findChat(chatId)!;
const runOf = (chatId: string) => chatNow(chatId).latestRun;
const itemsOf = (chatId: string) => daemon.store.listItems(chatId, null).items;
const emit = (
  event: Parameters<typeof daemon.runtime.session.events.next>[0],
) => daemon.runtime.session.events.next(event);

const write = (text: string, messageId = 'answer') =>
  emit({ type: AgentEventType.MessageChunk, messageId, text });
const finish = () =>
  emit({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Completed },
  });
const requestApproval = (approvalId = 'native-approval') => {
  emit({
    type: AgentEventType.ApprovalRequested,
    approvalId,
    title: 'Run rm',
    description: null,
    options: [
      { id: 'yes', kind: ApprovalOptionKind.Approve, name: 'Yes' },
      { id: 'no', kind: ApprovalOptionKind.Reject, name: 'No' },
    ],
  });
  emit({ type: AgentEventType.RunWaiting });
};
/** После `stop()` runtime сам отзывает запросы остановленной работы. */
const withdrawApproval = (approvalId = 'native-approval') =>
  emit({ type: AgentEventType.ApprovalClosed, approvalId });
const approvalIn = (chatId: string) =>
  itemsOf(chatId).find((item) => item.kind === ChatItemKind.Approval)!;

/** Ломает запись, как если бы место кончилось на середине транзакции. */
const failWrites = (table: string) => {
  const other = new DatabaseSync(path);
  other.exec(`CREATE TRIGGER broken BEFORE INSERT ON ${table}
    BEGIN SELECT RAISE(ABORT, 'disk is full'); END`);
  other.close();
};
const repairWrites = () => {
  const other = new DatabaseSync(path);
  other.exec('DROP TRIGGER broken');
  other.close();
};

it('records a run from the first message to the answer', async () => {
  const chatId = await createChat('Fix the build\nIt fails in CI');
  emit({ type: AgentEventType.RunStarted });
  write('Look');
  write('ing');
  emit({
    type: AgentEventType.Action,
    actionId: 'a',
    title: 'pnpm build',
    status: ActionStatus.Running,
  });
  emit({
    type: AgentEventType.Action,
    actionId: 'a',
    title: 'pnpm build',
    status: ActionStatus.Completed,
  });
  emit({ type: AgentEventType.Message, messageId: 'answer', text: 'Fixed' });
  finish();

  expect(daemon.runtime.session.sent).toEqual([
    'Fix the build\nIt fails in CI',
  ]);
  expect(chatNow(chatId)).toMatchObject({
    title: 'Fix the build',
    latestRun: { status: RunStatus.Completed },
  });
  expect(client.loadItems(chatId)).toMatchObject([
    {
      position: 1,
      text: 'Fix the build\nIt fails in CI',
      delivery: MessageDelivery.Delivered,
    },
    { position: 2, text: 'Fixed', status: MessageStatus.Completed },
    { position: 3, title: 'pnpm build', status: ActionStatus.Completed },
  ]);
  expect(client.of(ChatEvent.MessageChunk)).toMatchObject([
    { data: { offset: 4, text: 'ing' } },
  ]);
});

it('adds a message to the current run and starts a new one after it', async () => {
  const chatId = await createChat();
  const first = runOf(chatId).id;
  client.send(messageTo(chatId, 'Only the daemon'));
  await settle();
  expect(runOf(chatId).id).toBe(first);

  finish();
  client.send(messageTo(chatId, 'Now the tests'));
  await settle();

  expect(runOf(chatId).id).not.toBe(first);
  expect(daemon.runtime.opened).toHaveLength(1);
  expect(daemon.runtime.session.sent).toHaveLength(3);
});

it('loads a long chat in pages', async () => {
  const chatId = await createChat();
  for (let index = 0; index < 60; index++)
    emit({
      type: AgentEventType.Message,
      messageId: `${index}`,
      text: `${index}`,
    });

  const latest = client.loadItems(chatId);
  const earlier = client.loadItems(chatId, latest[0]!.position);

  expect(
    client.of(ChatEvent.ItemsLoaded).map(({ data }) => data.hasMore),
  ).toEqual([true, false]);
  expect([...earlier, ...latest].map(({ position }) => position)).toEqual(
    Array.from({ length: 61 }, (_, index) => index + 1),
  );
});

it('runs a repeated command once, even after a restart', async () => {
  const chatId = await createChat();
  const command = messageTo(chatId, 'And the tests');
  const id = crypto.randomUUID();

  expect(client.send(command, id)).toBeNull();
  expect(client.send(command, id)).toBeNull();
  await settle();
  expect(daemon.runtime.session.sent).toEqual([
    'Fix the build',
    'And the tests',
  ]);

  restart();
  client = daemon.openClient();
  expect(client.send(command, id)).toBeNull();
  await settle();

  expect(itemsOf(chatId)).toHaveLength(2);
  expect(runOf(chatId).status).toBe(RunStatus.Interrupted);
  expect(daemon.runtime.opened).toHaveLength(0);
});

it('answers a repeated rejected command with the same code', async () => {
  const chatId = crypto.randomUUID();
  const command = messageTo(chatId, 'Hello');
  const id = crypto.randomUUID();
  expect(client.send(command, id)).toBe(ChatsErrorCode.ChatNotFound);

  client.send({
    command: ChatCommand.CreateChat,
    data: {
      chatId,
      agentId,
      message: { id: crypto.randomUUID(), text: 'Hi' },
    },
  });

  expect(client.send(command, id)).toBe(ChatsErrorCode.ChatNotFound);
});

it('does not reuse ids of chats and messages', async () => {
  const chatId = await createChat();
  const [message] = itemsOf(chatId);
  const data = { chatId, message: { id: message!.id, text: 'Other' } };

  expect(client.send({ command: ChatCommand.SendMessage, data })).toBe(
    ChatsErrorCode.IdTaken,
  );
  expect(
    client.send({
      command: ChatCommand.CreateChat,
      data: { ...data, agentId, message: { ...data.message, id: agentId } },
    }),
  ).toBe(ChatsErrorCode.IdTaken);
});

it('interrupts a run after a restart and continues it only when asked', async () => {
  const chatId = await createChat();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  write('Half of ');
  write('the answer');
  vi.advanceTimersByTime(5000);
  vi.useRealTimers();
  emit({
    type: AgentEventType.Action,
    actionId: 'a',
    title: 'pnpm build',
    status: ActionStatus.Running,
  });
  requestApproval();

  restart();
  client = daemon.openClient();
  await settle();

  const { id: runId, status } = runOf(chatId);
  expect(status).toBe(RunStatus.Interrupted);
  expect(itemsOf(chatId).slice(1)).toMatchObject([
    { text: 'Half of the answer', status: MessageStatus.Unfinished },
    { status: ActionStatus.Cancelled },
    { status: ApprovalStatus.Expired },
  ]);
  expect(daemon.runtime.opened).toHaveLength(0);

  const continueRun = { command: ChatCommand.ContinueRun, data: { runId } };
  expect(client.send(continueRun)).toBeNull();
  expect(client.send(continueRun)).toBe(ChatsErrorCode.RunNotContinuable);
  await settle();

  expect(runOf(chatId)).toMatchObject({ status: RunStatus.Running });
  expect(daemon.runtime.opened).toEqual([{ agentId, sessionId: 'native-1' }]);
  expect(daemon.runtime.session.sent).toEqual([
    expect.stringContaining('interrupted'),
  ]);
});

const deliveriesIn = (chatId: string) =>
  itemsOf(chatId).flatMap((item) =>
    'delivery' in item ? [[item.text, item.delivery]] : [],
  );
const continueRun = (chatId: string) =>
  client.send({
    command: ChatCommand.ContinueRun,
    data: { runId: runOf(chatId).id },
  });

it('continues an interrupted work with a message, without continue-run', async () => {
  const chatId = await createChat();
  const interrupted = runOf(chatId).id;
  restart();
  client = daemon.openClient();

  expect(
    client.send(messageTo(chatId, 'Go on, but skip the tests')),
  ).toBeNull();
  await settle();

  expect(runOf(chatId)).toMatchObject({ status: RunStatus.Running });
  expect(runOf(chatId).id).not.toBe(interrupted);
  expect(daemon.runtime.opened).toEqual([{ agentId, sessionId: 'native-1' }]);
  expect(daemon.runtime.session.sent).toEqual(['Go on, but skip the tests']);
});

it('passes an undelivered message when the interrupted run is continued', async () => {
  daemon.runtime.openWith = () => new Promise(() => {});
  const chatId = await createChat();
  expect(deliveriesIn(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Pending],
  ]);

  restart();
  client = daemon.openClient();
  expect(deliveriesIn(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Undelivered],
  ]);
  expect(continueRun(chatId)).toBeNull();
  await settle();

  expect(daemon.runtime.session.sent).toEqual(['Fix the build']);
  expect(itemsOf(chatId)).toMatchObject([
    { delivery: MessageDelivery.Delivered, runId: runOf(chatId).id },
  ]);
});

it('continues a failed run, also after the continuation has failed', async () => {
  const chatId = await createChat();
  daemon.runtime.session.events.error(new Error('crashed'));

  daemon.runtime.openWith = () => Promise.reject(new Error('Signed out'));
  expect(continueRun(chatId)).toBeNull();
  await settle();
  expect(runOf(chatId)).toMatchObject({
    status: RunStatus.Failed,
    failureReason: 'Signed out',
  });

  daemon.runtime.openWith = null;
  expect(continueRun(chatId)).toBeNull();
  await settle();
  expect(daemon.runtime.session.sent).toEqual([
    expect.stringContaining('interrupted'),
  ]);

  finish();
  expect(continueRun(chatId)).toBe(ChatsErrorCode.RunNotContinuable);
});

it('asks to continue before a message sent while the session is opening', async () => {
  const chatId = await createChat();
  restart();
  client = daemon.openClient();

  continueRun(chatId);
  client.send(messageTo(chatId, 'Skip the tests'));
  await settle();

  expect(daemon.runtime.session.sent).toEqual([
    expect.stringContaining('interrupted'),
    'Skip the tests',
  ]);
});

it('does not know whether a message arrived when passing it failed', async () => {
  const chatId = await createChat();
  daemon.runtime.session.send = () => Promise.reject(new Error('closed'));
  client.send(messageTo(chatId, 'And the tests'));
  await settle();

  expect(deliveriesIn(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Delivered],
    ['And the tests', MessageDelivery.Unknown],
  ]);

  const message = itemsOf(chatId).at(-1)!;
  expect(chatNow(chatId).unknownMessageId).toBe(message.id);
  expect(continueRun(chatId)).toBe(ChatsErrorCode.RunNeedsResend);
  await settle();
  expect(daemon.runtime.sessions).toHaveLength(1);

  expect(resend(message.id, MessageDelivery.Unknown)).toBeNull();
  await settle();
  expect(chatNow(chatId).unknownMessageId).toBeNull();
  expect(daemon.runtime.session.sent.at(-1)).toBe('And the tests');
});

it('does not know whether a message arrived when the daemon stopped meanwhile', async () => {
  const chatId = await createChat();
  daemon.runtime.session.send = () => new Promise(() => {});
  client.send(messageTo(chatId, 'And the tests'));
  client.send(messageTo(chatId, 'And the docs'));
  await settle();

  restart();

  expect(deliveriesIn(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Delivered],
    ['And the tests', MessageDelivery.Unknown],
    ['And the docs', MessageDelivery.Undelivered],
  ]);
});

it('starts a run for a message that waited while the previous run ended', async () => {
  const chatId = await createChat();
  const first = runOf(chatId).id;
  client.send(messageTo(chatId, 'And the tests'));
  finish();
  await settle();

  const [, message] = itemsOf(chatId);
  expect(runOf(chatId).id).not.toBe(first);
  expect(message).toMatchObject({
    runId: runOf(chatId).id,
    delivery: MessageDelivery.Delivered,
  });
});

it('keeps the outcome of every run, even of one without items', async () => {
  const chatId = await createChat();
  daemon.runtime.openWith = () => Promise.reject(new Error('Signed out'));
  daemon.runtime.session.events.error(new Error('crashed'));
  continueRun(chatId);
  await settle();
  daemon.runtime.openWith = null;
  client.send(messageTo(chatId, 'I signed in'));
  await settle();
  finish();

  client.loadItems(chatId);

  const loaded = client.of(ChatEvent.ItemsLoaded).at(-1)!.data;
  expect(loaded.runs).toMatchObject([
    { position: 0, status: RunStatus.Failed, failureReason: 'crashed' },
    { position: 2, status: RunStatus.Failed, failureReason: 'Signed out' },
    { position: 3, status: RunStatus.Completed },
  ]);
  expect(loaded.items).toMatchObject([
    { position: 1, runId: loaded.runs[0]!.id },
    { position: 4, runId: loaded.runs[2]!.id },
  ]);
  const changed = client
    .of(ChatEvent.RunChanged)
    .map(({ data }) => data.run.id);
  expect(new Set(changed)).toEqual(new Set(loaded.runs.map(({ id }) => id)));
});

it('leaves finished runs alone after a restart', async () => {
  const chatId = await createChat();
  finish();
  const before = chatNow(chatId);

  restart();

  expect(chatNow(chatId)).toEqual(before);
});

it('passes the first answer to an approval and rejects the next one', async () => {
  const chatId = await createChat();
  requestApproval();
  const approvalId = approvalIn(chatId).id;
  const answer = (optionId: string) =>
    client.send({
      command: ChatCommand.AnswerApproval,
      data: { approvalId, optionId },
    });
  expect(runOf(chatId).status).toBe(RunStatus.Waiting);

  expect(answer('always')).toBe(ChatsErrorCode.ApprovalNotFound);
  expect(answer('yes')).toBeNull();
  expect(answer('no')).toBe(ChatsErrorCode.ApprovalClosed);
  emit({ type: AgentEventType.ApprovalClosed, approvalId: 'native-approval' });
  emit({ type: AgentEventType.RunResumed });

  expect(daemon.runtime.session.answers).toEqual([['native-approval', 'yes']]);
  expect(approvalIn(chatId)).toMatchObject({
    status: ApprovalStatus.Approved,
    selectedOptionId: 'yes',
  });
  expect(runOf(chatId).status).toBe(RunStatus.Running);
});

it.each([
  [
    'the runtime withdraws it',
    () =>
      emit({
        type: AgentEventType.ApprovalClosed,
        approvalId: 'native-approval',
      }),
  ],
  [
    'the runtime crashes',
    () => daemon.runtime.session.events.error(new Error('crashed')),
  ],
])('expires a pending approval when %s', async (_, end) => {
  const chatId = await createChat();
  requestApproval();

  end();

  const { id: approvalId, status } = approvalIn(chatId);
  expect(status).toBe(ApprovalStatus.Expired);
  expect(
    client.send({
      command: ChatCommand.AnswerApproval,
      data: { approvalId, optionId: 'yes' },
    }),
  ).toBe(ChatsErrorCode.ApprovalClosed);
});

it.each([RunStatus.Completed, RunStatus.Cancelled])(
  'keeps an approval of a subagent after the run is %s',
  async (status) => {
    const chatId = await createChat();
    requestApproval();
    emit({ type: AgentEventType.RunFinished, result: { status } });
    expect(runOf(chatId).status).toBe(status);
    expect(chatNow(chatId).needsAnswer).toBe(true);

    const { id: approvalId } = approvalIn(chatId);
    expect(
      client.send({
        command: ChatCommand.AnswerApproval,
        data: { approvalId, optionId: 'yes' },
      }),
    ).toBeNull();

    expect(approvalIn(chatId).status).toBe(ApprovalStatus.Approved);
    expect(daemon.runtime.session.answers).toEqual([
      ['native-approval', 'yes'],
    ]);
  },
);

it('expires an approval of an earlier run when the session is over', async () => {
  const chatId = await createChat();
  requestApproval();
  finish();

  daemon.runtime.session.events.error(new Error('crashed'));

  expect(approvalIn(chatId).status).toBe(ApprovalStatus.Expired);
});

it('holds a message until every open approval is answered', async () => {
  const chatId = await createChat();
  requestApproval();
  const first = approvalIn(chatId).id;
  requestApproval('another-approval');

  client.send(messageTo(chatId, 'And the tests'));
  await settle();
  expect(approvalIn(chatId).status).toBe(ApprovalStatus.Pending);
  expect(deliveriesIn(chatId).at(-1)).toEqual([
    'And the tests',
    MessageDelivery.Pending,
  ]);

  const answer = (approvalId: string) =>
    client.send({
      command: ChatCommand.AnswerApproval,
      data: { approvalId, optionId: 'yes' },
    });
  answer(first);
  await settle();
  expect(daemon.runtime.session.sent).toEqual(['Fix the build']);

  answer(daemon.store.listOpenItems(chatId)[0]!.id);
  await settle();
  expect(daemon.runtime.session.received).toEqual([
    'Fix the build',
    ['native-approval', 'yes'],
    ['another-approval', 'yes'],
    'And the tests',
  ]);
  expect(deliveriesIn(chatId).at(-1)).toEqual([
    'And the tests',
    MessageDelivery.Delivered,
  ]);
});

it('passes a held message when the approval closes without an answer', async () => {
  const chatId = await createChat();
  requestApproval();
  client.send(messageTo(chatId, 'And the tests'));
  await settle();

  emit({ type: AgentEventType.ApprovalClosed, approvalId: 'native-approval' });
  await settle();

  expect(daemon.runtime.session.sent.at(-1)).toBe('And the tests');
});

it('does not pass a held message after the run is stopped', async () => {
  const chatId = await createChat();
  requestApproval();
  client.send(messageTo(chatId, 'And the tests'));
  await settle();

  client.send({
    command: ChatCommand.StopRun,
    data: { runId: runOf(chatId).id },
  });
  withdrawApproval();
  emit({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Cancelled },
  });
  await settle();

  expect(daemon.runtime.session.sent).toEqual(['Fix the build']);
  expect(deliveriesIn(chatId).at(-1)).toEqual([
    'And the tests',
    MessageDelivery.Undelivered,
  ]);
  expect(runOf(chatId).status).toBe(RunStatus.Cancelled);
});

it('runs two chats of one agent at the same time', async () => {
  const first = await createChat('Fix the build');
  const firstSession = daemon.runtime.session;
  const second = await createChat('Update the docs');
  const secondSession = daemon.runtime.session;
  client.send(messageTo(first, 'And the tests'));
  await settle();

  expect(daemon.runtime.opened).toEqual([
    { agentId, sessionId: null },
    { agentId, sessionId: null },
  ]);
  expect(firstSession.sent).toEqual(['Fix the build', 'And the tests']);
  expect(secondSession.sent).toEqual(['Update the docs']);
  expect([first, second].map((id) => runOf(id).status)).toEqual([
    RunStatus.Running,
    RunStatus.Running,
  ]);

  finish();
  expect(runOf(first).status).toBe(RunStatus.Running);
  expect(runOf(second).status).toBe(RunStatus.Completed);
});

const askQuestions = (formId = 'native-form') =>
  emit({
    type: AgentEventType.QuestionsAsked,
    formId,
    questions: [
      {
        id: 'scope',
        header: null,
        text: 'What should I check?',
        options: [
          { label: 'Daemon', description: null },
          { label: 'Web', description: null },
        ],
        multiSelect: false,
        allowsOwnAnswer: false,
      },
      {
        id: 'notes',
        header: null,
        text: 'Anything else?',
        options: [{ label: 'No', description: null }],
        multiSelect: true,
        allowsOwnAnswer: true,
      },
    ],
  });
const formIn = (chatId: string) =>
  itemsOf(chatId).find((item) => item.kind === ChatItemKind.QuestionForm)!;
const answerQuestions = (
  formId: string,
  answers: QuestionAnswerDto[] | null,
  id?: string,
) =>
  client.send(
    { command: ChatCommand.AnswerQuestions, data: { formId, answers } },
    id,
  );
const webOnly = [{ questionId: 'scope', selected: ['Web'], text: null }];

it('passes an answer to questions once', async () => {
  const chatId = await createChat();
  askQuestions();
  emit({ type: AgentEventType.RunWaiting });
  const { id: formId } = formIn(chatId);
  const answers = [
    ...webOnly,
    { questionId: 'notes', selected: ['No'], text: 'But be quick' },
  ];
  const commandId = crypto.randomUUID();

  expect(answerQuestions(formId, answers, commandId)).toBeNull();
  expect(answerQuestions(formId, answers, commandId)).toBeNull();
  expect(answerQuestions(formId, null)).toBe(ChatsErrorCode.QuestionFormClosed);

  expect(formIn(chatId)).toMatchObject({
    status: QuestionFormStatus.Answered,
    answers,
  });
  expect(daemon.runtime.session.received).toEqual([
    'Fix the build',
    ['native-form', answers],
  ]);
});

it('skips questions', async () => {
  const chatId = await createChat();
  askQuestions();

  expect(answerQuestions(formIn(chatId).id, null)).toBeNull();

  expect(formIn(chatId).status).toBe(QuestionFormStatus.Skipped);
  expect(daemon.runtime.session.received.at(-1)).toEqual(['native-form', null]);
});

it.each([
  [
    'a foreign question',
    { questionId: 'other', selected: ['Web'], text: null },
  ],
  ['a foreign option', { questionId: 'scope', selected: ['iOS'], text: null }],
  [
    'two options where one is allowed',
    { questionId: 'scope', selected: ['Web', 'Daemon'], text: null },
  ],
  [
    'an own answer where it is not allowed',
    { questionId: 'scope', selected: [], text: 'Both' },
  ],
])('rejects %s and keeps the questions open', async (_, answer) => {
  const chatId = await createChat();
  askQuestions();

  expect(answerQuestions(formIn(chatId).id, [answer])).toBe(
    ChatsErrorCode.AnswerInvalid,
  );

  expect(formIn(chatId).status).toBe(QuestionFormStatus.Pending);
  expect(answerQuestions(formIn(chatId).id, webOnly)).toBeNull();
});

it('does not find questions that do not exist', async () => {
  const chatId = await createChat();

  for (const id of [crypto.randomUUID(), itemsOf(chatId)[0]!.id])
    expect(answerQuestions(id, null)).toBe(ChatsErrorCode.QuestionFormNotFound);
});

it('skips open questions before it passes a new message', async () => {
  const chatId = await createChat();
  askQuestions();

  client.send(messageTo(chatId, 'Forget it'));
  await settle();

  expect(formIn(chatId).status).toBe(QuestionFormStatus.Skipped);
  expect(daemon.runtime.session.received).toEqual([
    'Fix the build',
    ['native-form', null],
    'Forget it',
  ]);
});

it.each([
  [
    'the run is stopped',
    (chatId: string) => {
      client.send({
        command: ChatCommand.StopRun,
        data: { runId: runOf(chatId).id },
      });
      emit({
        type: AgentEventType.RunFinished,
        result: { status: RunStatus.Cancelled },
      });
    },
  ],
  [
    'the agent withdraws them',
    () => emit({ type: AgentEventType.QuestionsClosed, formId: 'native-form' }),
  ],
  [
    'the daemon restarts',
    () => {
      restart();
      client = daemon.openClient();
    },
  ],
])('expires open questions when %s', async (_, end) => {
  const chatId = await createChat();
  askQuestions();

  end(chatId);

  expect(formIn(chatId).status).toBe(QuestionFormStatus.Expired);
  expect(answerQuestions(formIn(chatId).id, webOnly)).toBe(
    ChatsErrorCode.QuestionFormClosed,
  );
});

it('keeps questions that outlive their run until the session is over', async () => {
  const chatId = await createChat();
  askQuestions();
  finish();
  expect(runOf(chatId).status).toBe(RunStatus.Completed);
  expect(formIn(chatId).status).toBe(QuestionFormStatus.Pending);

  expect(answerQuestions(formIn(chatId).id, webOnly)).toBeNull();
  emit({ type: AgentEventType.RunStarted });
  expect(runOf(chatId).status).toBe(RunStatus.Running);

  const other = await createChat();
  askQuestions();
  finish();
  restart();
  expect(runOf(other).status).toBe(RunStatus.Completed);
  expect(formIn(other).status).toBe(QuestionFormStatus.Expired);
});

it('fails the run when the runtime crashes and then resumes its session', async () => {
  const chatId = await createChat();
  write('Almost');
  daemon.runtime.session.events.error(new Error('Claude Code crashed'));

  expect(runOf(chatId)).toMatchObject({
    status: RunStatus.Failed,
    failureReason: 'Claude Code crashed',
  });
  expect(itemsOf(chatId)[1]).toMatchObject({
    text: 'Almost',
    status: MessageStatus.Unfinished,
  });

  client.send(messageTo(chatId, 'Try again'));
  await settle();
  expect(daemon.runtime.opened[1]).toEqual({ agentId, sessionId: 'native-1' });
});

it('passes a message once when the user sends it again after a failure', async () => {
  daemon.runtime.openWith = () => Promise.reject(new Error('Signed out'));
  const chatId = await createChat();
  expect(deliveriesIn(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Undelivered],
  ]);

  daemon.runtime.openWith = null;
  client.send(messageTo(chatId, 'Fix the build'));
  await settle();

  expect(daemon.runtime.session.sent).toEqual(['Fix the build']);
  expect(deliveriesIn(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Undelivered],
    ['Fix the build', MessageDelivery.Delivered],
  ]);
});

const resend = (
  messageId: string,
  delivery:
    | typeof MessageDelivery.Undelivered
    | typeof MessageDelivery.Unknown = MessageDelivery.Undelivered,
  id?: string,
  runId = daemon.store.findItem(messageId)?.runId ?? crypto.randomUUID(),
) =>
  client.send(
    {
      command: ChatCommand.ResendMessage,
      data: { messageId, runId, delivery },
    },
    id,
  );
/** Чат, первое сообщение которого не дошло, а run закончился ошибкой. */
const createUndelivered = async () => {
  daemon.runtime.openWith = () => Promise.reject(new Error('Signed out'));
  const chatId = await createChat();
  daemon.runtime.openWith = null;
  return { chatId, messageId: itemsOf(chatId)[0]!.id };
};
const stopRun = (chatId: string) => {
  client.send({
    command: ChatCommand.StopRun,
    data: { runId: runOf(chatId).id },
  });
  emit({
    type: AgentEventType.RunFinished,
    result: { status: RunStatus.Cancelled },
  });
};

it('sends an undelivered message again once, even if the command repeats', async () => {
  const { chatId, messageId } = await createUndelivered();
  const failed = runOf(chatId).id;
  const commandId = crypto.randomUUID();

  const repeat = () =>
    resend(messageId, MessageDelivery.Undelivered, commandId, failed);
  expect(repeat()).toBeNull();
  expect(repeat()).toBeNull();
  expect(resend(messageId)).toBe(ChatsErrorCode.MessageDeliveryChanged);
  await settle();
  expect(resend(messageId)).toBe(ChatsErrorCode.MessageDeliveryChanged);

  expect(runOf(chatId).id).not.toBe(failed);
  expect(itemsOf(chatId)).toMatchObject([
    {
      id: messageId,
      runId: runOf(chatId).id,
      delivery: MessageDelivery.Delivered,
    },
  ]);
  expect(daemon.runtime.session.sent).toEqual(['Fix the build']);

  const { session } = daemon.runtime;
  restart();
  client = daemon.openClient();
  expect(repeat()).toBeNull();
  await settle();
  expect(daemon.runtime.sessions).toEqual([]);
  expect(session.sent).toHaveLength(1);
});

it.each([
  ['in the current run', false],
  ['in a new run', true],
])(
  'sends a message again after a later run has started, %s',
  async (_, isFinished) => {
    const { chatId, messageId } = await createUndelivered();
    client.send(messageTo(chatId, 'And the tests'));
    await settle();
    const later = runOf(chatId).id;
    expect(daemon.runtime.session.sent).toEqual(['And the tests']);
    if (isFinished) finish();

    expect(resend(messageId)).toBeNull();
    await settle();

    expect(daemon.runtime.session.sent).toEqual([
      'And the tests',
      'Fix the build',
    ]);
    expect(runOf(chatId).id === later).toBe(!isFinished);
    expect(itemsOf(chatId)[0]).toMatchObject({
      id: messageId,
      runId: runOf(chatId).id,
    });
  },
);

it('sends a message again after its run was cancelled', async () => {
  const chatId = await createChat();
  requestApproval();
  client.send(messageTo(chatId, 'And the tests'));
  withdrawApproval();
  stopRun(chatId);
  await settle();
  const cancelled = runOf(chatId);
  expect(cancelled.status).toBe(RunStatus.Cancelled);

  expect(resend(itemsOf(chatId).at(-1)!.id)).toBeNull();
  await settle();

  expect(runOf(chatId).id).not.toBe(cancelled.id);
  expect(daemon.runtime.session.sent).toEqual([
    'Fix the build',
    'And the tests',
  ]);
});

it('holds a message sent again until the approval is answered', async () => {
  const { chatId, messageId } = await createUndelivered();
  client.send(messageTo(chatId, 'And the tests'));
  await settle();
  requestApproval();

  expect(resend(messageId)).toBeNull();
  await settle();
  expect(deliveriesIn(chatId)[0]).toEqual([
    'Fix the build',
    MessageDelivery.Pending,
  ]);
  expect(daemon.runtime.session.sent).toEqual(['And the tests']);

  client.send({
    command: ChatCommand.AnswerApproval,
    data: { approvalId: approvalIn(chatId).id, optionId: 'yes' },
  });
  await settle();
  expect(daemon.runtime.session.received).toEqual([
    'And the tests',
    ['native-approval', 'yes'],
    'Fix the build',
  ]);
});

it('does not pass a message sent again once more when the run is continued', async () => {
  const { chatId, messageId } = await createUndelivered();
  resend(messageId);
  await settle();
  restart();
  client = daemon.openClient();

  expect(continueRun(chatId)).toBeNull();
  await settle();

  expect(daemon.runtime.session.sent).toEqual([
    expect.stringContaining('interrupted'),
  ]);
});

it('passes a message once when sending it again did not reach the agent', async () => {
  const { chatId, messageId } = await createUndelivered();
  daemon.runtime.openWith = () => Promise.reject(new Error('Signed out'));
  resend(messageId);
  await settle();
  expect(deliveriesIn(chatId)).toEqual([
    ['Fix the build', MessageDelivery.Undelivered],
  ]);

  daemon.runtime.openWith = null;
  expect(continueRun(chatId)).toBeNull();
  await settle();
  expect(resend(messageId)).toBe(ChatsErrorCode.MessageDeliveryChanged);
  expect(daemon.runtime.session.sent).toEqual(['Fix the build']);
});

it('sends an unknown message again only if the user knows it may have arrived', async () => {
  const chatId = await createChat();
  daemon.runtime.session.send = () => Promise.reject(new Error('closed'));
  client.send(messageTo(chatId, 'And the tests'));
  await settle();
  const messageId = itemsOf(chatId).at(-1)!.id;

  expect(resend(messageId)).toBe(ChatsErrorCode.MessageDeliveryChanged);
  expect(resend(messageId, MessageDelivery.Unknown)).toBeNull();
  await settle();

  expect(daemon.runtime.session.sent.at(-1)).toBe('And the tests');
});

const ASKS_TO_CONTINUE = expect.stringContaining('interrupted');

it.each([MessageDelivery.Unknown, MessageDelivery.Undelivered] as const)(
  'asks to continue the interrupted work before an %s message sent again',
  async (delivery) => {
    const chatId = await createChat();
    write('Working');
    if (delivery === MessageDelivery.Unknown)
      daemon.runtime.session.send = () => Promise.reject(new Error('closed'));
    else requestApproval();
    client.send(messageTo(chatId, 'And the tests'));
    await settle();
    restart();
    client = daemon.openClient();
    daemon.runtime.openWith = () => Promise.reject(new Error('Signed out'));
    const { id: messageId } = itemsOf(chatId).findLast(
      (item) => 'delivery' in item,
    )!;

    expect(resend(messageId, delivery)).toBeNull();
    await settle();
    // Работу помнит и run, который её так и не продолжил.
    daemon.runtime.openWith = null;
    expect(resend(messageId)).toBeNull();
    await settle();

    expect(daemon.runtime.session.sent).toEqual([
      ASKS_TO_CONTINUE,
      'And the tests',
    ]);
  },
);

it('sends only the message again when it was the first task', async () => {
  daemon.runtime.openWith = async (session) => {
    daemon.runtime.sessions.push(session);
    session.send = async () => {
      session.events.next({
        type: AgentEventType.Message,
        messageId: 'a',
        text: 'Started',
      });
      throw new Error('closed');
    };
    return session;
  };
  const chatId = await createChat();
  daemon.runtime.openWith = null;
  expect(itemsOf(chatId)).toHaveLength(2);

  resend(itemsOf(chatId)[0]!.id, MessageDelivery.Unknown);
  await settle();

  expect(daemon.runtime.session.sent).toEqual(['Fix the build']);
});

it('sends only the message again after the user cancelled the work', async () => {
  const chatId = await createChat();
  requestApproval();
  client.send(messageTo(chatId, 'And the tests'));
  withdrawApproval();
  stopRun(chatId);
  const messageId = itemsOf(chatId).at(-1)!.id;

  expect(resend(messageId)).toBeNull();
  await settle();

  expect(daemon.runtime.session.sent).toEqual([
    'Fix the build',
    'And the tests',
  ]);
});

it('recognizes a repeated command whatever the order of its fields', async () => {
  const chatId = await createChat();
  const id = crypto.randomUUID();
  const message = { id: crypto.randomUUID(), text: 'Go on' };

  client.sendRaw({
    id,
    command: ChatCommand.SendMessage,
    data: { chatId, message },
  });
  const repeated = client.sendRaw({
    data: { message: { text: message.text, id: message.id }, chatId },
    command: ChatCommand.SendMessage,
    id,
  });

  expect(repeated).toBeNull();
  expect(itemsOf(chatId)).toHaveLength(2);
});

it('recognizes a repeated command after its contract got a field with a default', async () => {
  const chatId = await createChat();
  const input = {
    id: crypto.randomUUID(),
    ...messageTo(chatId, 'Go on'),
  };
  client.sendRaw(input);
  const { safeParse } = chatCommandSchema;
  vi.spyOn(chatCommandSchema, 'safeParse').mockImplementation((received) => {
    const parsed = safeParse(received);
    if (parsed.data) Object.assign(parsed.data.data, { mode: 'default' });
    return parsed;
  });

  expect(client.sendRaw(input)).toBeNull();

  vi.restoreAllMocks();
  expect(itemsOf(chatId)).toHaveLength(2);
});

it('skips open questions before it sends a message again', async () => {
  const { chatId, messageId } = await createUndelivered();
  client.send(messageTo(chatId, 'And the tests'));
  await settle();
  askQuestions();

  resend(messageId);
  await settle();

  expect(formIn(chatId)).toMatchObject({ status: QuestionFormStatus.Skipped });
  expect(daemon.runtime.session.received).toEqual([
    'And the tests',
    ['native-form', null],
    'Fix the build',
  ]);
});

it('sends again only messages of the account', async () => {
  const chatId = await createChat();
  reply('Done');

  for (const id of [itemsOf(chatId).at(-1)!.id, crypto.randomUUID()])
    expect(resend(id)).toBe(ChatsErrorCode.MessageNotFound);
});

it('stops the agent, or the run alone while the session is opening', async () => {
  const stop = (chatId: string) =>
    client.send({
      command: ChatCommand.StopRun,
      data: { runId: runOf(chatId).id },
    });
  const opened = await createChat();
  expect(stop(opened)).toBeNull();
  expect(daemon.runtime.session.isStopped).toBe(true);

  const opening = Promise.withResolvers<void>();
  const late = vi.fn<() => void>();
  daemon.runtime.openWith = async (session) => {
    await opening.promise;
    session.close = async () => late();
    daemon.runtime.sessions.push(session);
    return session;
  };
  const unopened = await createChat();
  expect(stop(unopened)).toBeNull();
  expect(runOf(unopened).status).toBe(RunStatus.Cancelled);
  opening.resolve();
  await settle();

  expect(late).toHaveBeenCalledOnce();
  expect(deliveriesIn(unopened)).toEqual([
    ['Fix the build', MessageDelivery.Undelivered],
  ]);
  expect(daemon.runtime.session.sent).toEqual([]);
});

const markRead = (
  chatId: string,
  position: number,
  from = client,
  id?: string,
) =>
  from.send({ command: ChatCommand.MarkRead, data: { chatId, position } }, id);
const reply = (text: string) =>
  emit({ type: AgentEventType.Message, messageId: text, text });
const marksOf = (chatId: string) => {
  const { readPosition, latestAgentMessagePosition } = chatNow(chatId);
  return { read: readPosition, latest: latestAgentMessagePosition };
};
/** Последнее, что клиент узнал об отметке чата. */
const markSeenBy = (from: TestClient) =>
  from.of(ChatEvent.ChatChanged).at(-1)?.data.chat.readPosition;

it('shares the unread mark between clients and never moves it back', async () => {
  const phone = daemon.openClient();
  const chatId = await createChat();
  expect(marksOf(chatId)).toEqual({ read: 0, latest: 0 });
  reply('one');
  reply('two');
  expect(marksOf(chatId)).toEqual({ read: 0, latest: 3 });
  const { updatedAt } = chatNow(chatId);

  const id = crypto.randomUUID();
  expect(markRead(chatId, 3, phone, id)).toBeNull();
  expect([markSeenBy(phone), markSeenBy(client)]).toEqual([3, 3]);

  const events = client.events.length;
  expect(markRead(chatId, 2, phone)).toBeNull();
  reply('three');
  expect(markRead(chatId, 3, phone, id)).toBeNull();
  expect(marksOf(chatId)).toEqual({ read: 3, latest: 4 });
  expect(chatNow(chatId).updatedAt).toBe(updatedAt);
  // Только новое сообщение и чат с ним.
  expect(client.events).toHaveLength(events + 2);
});

it('does not mark messages that are still to come as read', async () => {
  const chatId = await createChat();
  write('Hel');
  reply('later');
  expect(marksOf(chatId)).toEqual({ read: 0, latest: 0 });

  expect(markRead(chatId, 1000)).toBeNull();
  emit({ type: AgentEventType.Message, messageId: 'answer', text: 'Hello' });

  expect(marksOf(chatId)).toEqual({ read: 0, latest: 3 });
  markRead(chatId, 1000);
  reply('next');
  expect(marksOf(chatId)).toEqual({ read: 3, latest: 4 });
  expect(markRead(crypto.randomUUID(), 1)).toBe(ChatsErrorCode.ChatNotFound);
});

it('keeps the unread mark for offline clients and after a restart', async () => {
  const chatId = await createChat();
  reply('one');
  const { cursor } = client;
  client.disconnect();
  markRead(chatId, 2, daemon.openClient());

  expect(markSeenBy(daemon.openClient(cursor))).toBe(2);

  write('Cut off');
  restart();
  expect(marksOf(chatId)).toEqual({ read: 2, latest: 3 });
});

it.each([
  ['an approval', () => requestApproval(), () => withdrawApproval()],
  [
    'questions',
    () => askQuestions(),
    () => emit({ type: AgentEventType.QuestionsClosed, formId: 'native-form' }),
  ],
])(
  'shows that %s needs an answer even if the chat is read',
  async (_, ask, close) => {
    const chatId = await createChat();
    ask();
    markRead(chatId, 1000);
    const needsAnswer = () =>
      client.of(ChatEvent.ChatChanged).at(-1)?.data.chat.needsAnswer;
    expect(needsAnswer()).toBe(true);

    close();

    expect(needsAnswer()).toBe(false);
  },
);

it('leads to the earliest approval or questions that need an answer', async () => {
  const chatId = await createChat();
  const position = () => {
    const { chat } = client.of(ChatEvent.ChatChanged).at(-1)!.data;
    return chat.needsAnswerPosition;
  };
  expect(position()).toBeNull();
  askQuestions();
  requestApproval();
  const form = formIn(chatId);
  const approval = approvalIn(chatId);

  expect(position()).toBe(form.position);
  answerQuestions(form.id, null);
  expect(position()).toBe(approval.position);
  client.send({
    command: ChatCommand.AnswerApproval,
    data: { approvalId: approval.id, optionId: 'yes' },
  });
  expect(position()).toBeNull();
});

it('loads the run of a message that moved to a run after its page', async () => {
  const chatId = await createChat();
  requestApproval();
  client.send(messageTo(chatId, 'And the tests'));
  for (let index = 0; index < 60; index++) reply(`${index}`);
  restart();
  client = daemon.openClient();
  continueRun(chatId);
  await settle();

  const latest = client.loadItems(chatId);
  const earlier = client.loadItems(chatId, latest[0]!.position);

  const moved = earlier.find(
    (item) => 'text' in item && item.text === 'And the tests',
  );
  const { runs } = client.of(ChatEvent.ItemsLoaded).at(-1)!.data;
  const run = runs.find(({ id }) => id === moved?.runId);
  expect(run?.id).toBe(runOf(chatId).id);
  expect(run?.position).toBeGreaterThan(latest[0]!.position);
});

it('sends only what was missed, in the order of seq', async () => {
  const chatId = await createChat();
  const { cursor } = client;
  client.disconnect();
  const seen = client.events.length;
  write('Hel');
  emit({ type: AgentEventType.Message, messageId: 'answer', text: 'Hello' });
  write('Str', 'next');
  write('eam', 'next');

  const returned = daemon.openClient(cursor);

  expect(client.events).toHaveLength(seen);
  expect(returned.events).toMatchObject([
    {
      event: ChatEvent.ChatChanged,
      data: { chat: { latestAgentMessagePosition: 2 } },
    },
    { event: ChatEvent.ItemChanged, data: { item: { text: 'Hello' } } },
    { event: ChatEvent.ItemChanged, data: { item: { text: 'Str' } } },
    { event: ChatEvent.MessageChunk, data: { offset: 0, text: 'Stream' } },
    { event: ChatEvent.CommandAccepted },
  ]);
  expect(returned.loadItems(chatId).at(-1)).toMatchObject({ text: 'Stream' });

  write('ing', 'next');
  expect(returned.events.at(-1)).toMatchObject({
    data: { offset: 6, text: 'ing' },
  });
});

it('sends the same changes to every client', async () => {
  const other = daemon.openClient();
  await createChat();
  write('Hello');

  const changes = (events: TestClient['events']) =>
    events.filter(({ event }) => event !== ChatEvent.CommandAccepted);
  expect(changes(other.events)).toEqual(changes(client.events));
});

it('sends a snapshot after a restart and when the store is created again', async () => {
  const chatId = await createChat();
  const { cursor } = client;
  restart();
  const restarted = daemon.openClient(cursor);
  expect(restarted.events[0]).toMatchObject({
    event: ChatEvent.Snapshot,
    data: {
      chats: [{ id: chatId, latestRun: { status: RunStatus.Interrupted } }],
    },
  });

  daemon.crash();
  for (const file of readdirSync(folder)) rmSync(join(folder, file));
  daemon = new TestDaemon(path);

  expect(daemon.openClient(restarted.cursor).events[0]).toMatchObject({
    event: ChatEvent.Snapshot,
    data: { chats: [] },
  });
});

it('does not take a store restored from a copy for the old one', async () => {
  const chatId = await createChat();
  daemon.crash();
  const copy = `${path}.copy`;
  copyFileSync(path, copy);
  daemon = new TestDaemon(path);
  client = daemon.openClient();
  client.send(messageTo(chatId, 'Lost with the disk'));
  await settle();
  const { cursor } = client;

  daemon.crash();
  for (const file of [path, `${path}-wal`, `${path}-shm`])
    rmSync(file, { force: true });
  copyFileSync(copy, path);
  daemon = new TestDaemon(path);
  client = daemon.openClient();
  // Номера снова дошли до тех, что знает прежний клиент.
  for (let index = 0; index < 20; index++)
    client.send(messageTo(chatId, `${index}`));

  expect(daemon.openClient(cursor).events[0]?.event).toBe(ChatEvent.Snapshot);
});

it('sends a snapshot to a client that knows more than the store or missed too much', async () => {
  const chatId = await createChat();
  const { storeId, seq } = client.cursor;
  const firstEvent = (known: number) =>
    daemon.openClient({ storeId, seq: known }).events[0]?.event;
  expect(firstEvent(seq + 1)).toBe(ChatEvent.Snapshot);
  expect(firstEvent(seq)).toBe(ChatEvent.CommandAccepted);

  daemon.store.write(() => {
    for (let index = 0; index <= 1000; index++)
      daemon.store.addItem({
        kind: ChatItemKind.Action,
        id: crypto.randomUUID(),
        chatId,
        runId: runOf(chatId).id,
        createdAt: new Date().toISOString(),
        title: 'ls',
        status: ActionStatus.Completed,
      });
  });
  expect(firstEvent(seq)).toBe(ChatEvent.Snapshot);
});

it('requires a subscription of the same version first', () => {
  const silent = daemon.openSilentClient();
  expect(silent.send(messageTo(crypto.randomUUID(), 'Hi'))).toBe(
    ChatsErrorCode.NotSubscribed,
  );

  const id = crypto.randomUUID();
  // У другой версии подписка может выглядеть иначе.
  silent.sendRaw({
    id,
    command: ChatCommand.Subscribe,
    data: { protocolVersion: 999, since: 'yesterday' },
  });
  expect(silent.events.at(-1)).toEqual({
    event: ChatEvent.ProtocolUnsupported,
    data: { commandId: id, protocolVersion: CHATS_PROTOCOL_VERSION },
  });

  expect(silent.subscribe()).toBeNull();
});

it('rejects an invalid command and disconnects when it has no id', () => {
  const id = crypto.randomUUID();
  expect(client.sendRaw({ id, command: 'rename-chat', data: {} })).toBe(
    ChatsErrorCode.InvalidCommand,
  );
  expect(client.send({ ...messageTo(id, ' \n') })).toBe(
    ChatsErrorCode.InvalidCommand,
  );
  expect(client.isDisconnected).toBe(false);

  client.sendRaw({ command: ChatCommand.StopRun });
  expect(client.isDisconnected).toBe(true);
});

/** Всё, что лежит в файлах базы, включая журнал WAL. */
const storedBytes = () =>
  readdirSync(folder)
    .map((file) => readFileSync(join(folder, file), 'utf8'))
    .join();

it('deletes the chats of one agent and does not let them come back', async () => {
  const deletedId = crypto.randomUUID();
  const deleted = await createChat('Secret plan', deletedId);
  const session = daemon.runtime.session;
  const kept = await createChat('Public plan');
  const { cursor } = client;
  client.disconnect();
  expect(storedBytes()).toContain('Secret plan');

  await daemon.deleteAgentChats.execute(deletedId);
  session.events.next({
    type: AgentEventType.Message,
    messageId: 'late',
    text: 'Too late',
  });

  expect(session.isClosed).toBe(true);
  expect(daemon.store.findChat(deleted)).toBeNull();
  expect(chatNow(kept).title).toBe('Public plan');
  expect(storedBytes()).not.toContain('Secret plan');

  client = daemon.openClient(cursor);
  expect(client.of(ChatEvent.ChatDeleted)).toMatchObject([
    { data: { chatId: deleted } },
  ]);
  const recreate = (agent: string) =>
    client.send({
      command: ChatCommand.CreateChat,
      data: {
        chatId: deleted,
        agentId: agent,
        message: { id: crypto.randomUUID(), text: 'Again' },
      },
    });
  expect(recreate(deletedId)).toBe(ChatsErrorCode.AgentNotFound);
  expect(recreate(agentId)).toBe(ChatsErrorCode.IdTaken);
});

it('starts new chats of an agent the server has brought back', async () => {
  const chatId = mainChatIdOf(agentId);
  const start = () =>
    client.send({
      command: ChatCommand.CreateChat,
      data: {
        chatId,
        agentId,
        message: { id: crypto.randomUUID(), text: 'Hello' },
      },
    });
  expect(start()).toBeNull();
  await settle();
  await daemon.deleteAgentChats.execute(agentId);
  expect(start()).toBe(ChatsErrorCode.AgentNotFound);

  daemon.chats.restoreAgent.execute(agentId);

  expect(start()).toBeNull();
  expect(itemsOf(chatId)).toHaveLength(1);
});

it('tells a client that was offline about a chat erased before the agent came back', async () => {
  const chatId = mainChatIdOf(agentId);
  const start = (text: string) =>
    client.send({
      command: ChatCommand.CreateChat,
      data: { chatId, agentId, message: { id: crypto.randomUUID(), text } },
    });
  start('Old');
  await settle();
  const { cursor } = client;
  client.disconnect();
  const deleteAndRestore = async () => {
    await daemon.deleteAgentChats.execute(agentId);
    daemon.chats.restoreAgent.execute(agentId);
  };
  const cursorNow = () => daemon.openClient().cursor;
  const changesSince = (known: typeof cursor) => {
    client = daemon.openClient(known);
    return client.events
      .filter(
        ({ event }) =>
          event === ChatEvent.ChatDeleted || event === ChatEvent.ChatChanged,
      )
      .map(({ event }) => event);
  };

  await deleteAndRestore();
  expect(changesSince(cursor)).toEqual([ChatEvent.ChatDeleted]);
  expect(client.of(ChatEvent.ChatDeleted)[0]?.data.chatId).toBe(chatId);
  const afterDeletion = cursorNow();
  expect(changesSince(afterDeletion)).toEqual([]);

  expect(start('New')).toBeNull();
  await settle();
  expect(changesSince(cursor)).toEqual([
    ChatEvent.ChatDeleted,
    ChatEvent.ChatChanged,
  ]);
  expect(changesSince(afterDeletion)).toEqual([ChatEvent.ChatChanged]);

  const beforeSecond = cursorNow();
  await deleteAndRestore();
  expect(changesSince(beforeSecond)).toEqual([ChatEvent.ChatDeleted]);
  expect(changesSince(cursor)).toEqual([ChatEvent.ChatDeleted]);
});

it('deletes nothing for clients when the agent had no main chat', async () => {
  const other = await createChat();
  await daemon.deleteAgentChats.execute(agentId);

  daemon.chats.restoreAgent.execute(agentId);

  expect(
    client.of(ChatEvent.ChatDeleted).map(({ data }) => data.chatId),
  ).toEqual([other]);
});

it('keeps all chats when the deleted agent is unknown', async () => {
  const chatId = await createChat();

  await daemon.deleteAgentChats.execute(crypto.randomUUID());

  expect(itemsOf(chatId)).toHaveLength(1);
  expect(runOf(chatId).status).toBe(RunStatus.Running);
});

it('starts the main chat once, even from two devices', async () => {
  const chatId = mainChatIdOf(agentId);
  const start = (text: string) =>
    client.send({
      command: ChatCommand.CreateChat,
      data: { chatId, agentId, message: { id: crypto.randomUUID(), text } },
    });

  expect(start('From the phone')).toBeNull();
  expect(start('From the laptop')).toBeNull();
  await settle();

  expect(daemon.runtime.session.sent).toEqual([
    'From the phone',
    'From the laptop',
  ]);
  expect(chatNow(chatId).title).toBe('From the phone');
});

it('shows the latest finished message in the list of chats', async () => {
  const chatId = await createChat('x'.repeat(300));
  expect(chatNow(chatId).latestMessage).toMatchObject({
    author: MessageAuthor.Account,
    text: 'x'.repeat(200),
  });

  write('Look');
  expect(chatNow(chatId).latestMessage?.author).toBe(MessageAuthor.Account);
  emit({
    type: AgentEventType.Message,
    messageId: 'answer',
    text: 'Looking',
  });

  const latest = client.of(ChatEvent.ChatChanged).at(-1)?.data.chat;
  expect(latest?.latestMessage).toMatchObject({
    author: MessageAuthor.Agent,
    text: 'Looking',
  });
});

it('keeps nothing of a command that was saved only in part', async () => {
  const chatId = crypto.randomUUID();
  const id = crypto.randomUUID();
  const command = {
    command: ChatCommand.CreateChat,
    data: {
      chatId,
      agentId,
      message: { id: crypto.randomUUID(), text: 'Hi' },
    },
  };
  // Ответ на команду записывается последним, после чата и сообщения.
  failWrites('command');

  expect(client.send(command, id)).toBe(ChatsErrorCode.StorageFailed);
  await settle();
  expect(daemon.store.findChat(chatId)).toBeNull();
  expect(client.of(ChatEvent.ChatChanged)).toHaveLength(0);
  expect(daemon.runtime.opened).toHaveLength(0);

  repairWrites();
  expect(client.send(command, id)).toBeNull();
  await settle();
  expect(itemsOf(chatId)).toHaveLength(1);
  expect(daemon.runtime.session.sent).toEqual(['Hi']);
});

it('closes the session when an answer cannot be saved and recovers later', async () => {
  const chatId = await createChat();
  const before = client.events.length;
  failWrites('change');

  write('Lost');
  await settle();

  expect(daemon.runtime.session.isClosed).toBe(true);
  expect(client.events).toHaveLength(before);
  expect(itemsOf(chatId)).toHaveLength(1);

  repairWrites();
  restart();
  expect(runOf(chatId).status).toBe(RunStatus.Interrupted);
});

it('keeps the chats when deleting them fails', async () => {
  const chatId = await createChat();
  failWrites('change');

  await expect(daemon.deleteAgentChats.execute(agentId)).rejects.toThrow(
    'disk is full',
  );

  repairWrites();
  expect(itemsOf(chatId)).toHaveLength(1);
});
