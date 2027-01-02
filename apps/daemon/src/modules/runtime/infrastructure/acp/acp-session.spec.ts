import {
  agent,
  methods,
  RequestError,
  type AgentContext,
  type SessionUpdate,
  type Stream,
} from '@agentclientprotocol/sdk/experimental/v2';
import { Logger } from '@nestjs/common';
import { beforeEach, expect, it, vi } from 'vitest';

import { RuntimeSessionFailedException } from '../../application/exceptions/index.js';
import {
  ActionStatus,
  ApprovalOptionKind,
  RunResult,
  RuntimeSessionEventType,
  type RuntimeSessionEvent,
} from '../../application/ports/index.js';

import { AcpSession } from './acp-session.js';

const SESSION_ID = 'session';
const FOLDER = '/project';

const UNKNOWN_OPTION = { optionId: 'odd', name: 'Odd', kind: '_custom' };
const OPTIONS = [
  { optionId: 'yes', name: 'Yes', kind: 'allow_once' },
  { optionId: 'no', name: 'No', kind: 'reject_once' },
  UNKNOWN_OPTION,
];

const streamPair = (): [Stream, Stream] => {
  const toAgent = new TransformStream();
  const toClient = new TransformStream({
    start: (controller) => {
      crashRuntime = () => controller.terminate();
    },
  });

  return [
    { writable: toAgent.writable, readable: toClient.readable },
    { writable: toClient.writable, readable: toAgent.readable },
  ];
};

const newSession = vi.fn();
const resumeSession = vi.fn();
const cancelSession = vi.fn();
const stopAdapter = vi.fn(async () => 'exited with code 1');
const initialize = vi.fn();
let events: RuntimeSessionEvent[];
let runtime: AgentContext;
let crashRuntime: () => void;

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  events = [];
});

const open = async (options = {}) => {
  const [clientStream, agentStream] = streamPair();
  const connection = agent()
    .onRequest(methods.agent.initialize, async ({ params }) => {
      await initialize();
      return {
        protocolVersion: params.protocolVersion,
        info: { name: 'fake', version: '1.0.0' },
        capabilities: { session: { systemPrompt: {} } },
      };
    })
    .onRequest(methods.agent.session.new, ({ params }) => {
      newSession(params);
      return { sessionId: SESSION_ID };
    })
    .onRequest(methods.agent.session.resume, ({ params }) => {
      resumeSession(params);
      return {};
    })
    .onRequest(methods.agent.session.prompt, () => ({ messageId: 'prompt' }))
    .onNotification(methods.agent.session.cancel, ({ params }) =>
      cancelSession(params),
    )
    .connect(agentStream);
  runtime = connection.client;

  const session = await AcpSession.open(
    {
      stream: clientStream,
      lastOutput: () => '[idle-compaction] skip',
      stop: stopAdapter,
    },
    { folder: FOLDER, ...options },
  );
  session.events.subscribe({
    next: (event) => events.push(event),
    error: () => {},
  });
  return session;
};

const update = (value: SessionUpdate, sessionId = SESSION_ID) =>
  runtime.notify(methods.client.session.update, { sessionId, update: value });

const message = (text: string): SessionUpdate => ({
  sessionUpdate: 'agent_message_chunk',
  messageId: 'answer',
  content: { type: 'text', text },
});

const requestApproval = (signal?: AbortSignal, options = OPTIONS) =>
  runtime.request(
    methods.client.session.requestPermission,
    {
      sessionId: SESSION_ID,
      title: 'Run command?',
      options,
    },
    { cancellationSignal: signal },
  );

const requestedApproval = async () =>
  vi.waitFor(() => {
    const event = events.find(
      ({ type }) => type === RuntimeSessionEventType.ApprovalRequested,
    );
    if (event?.type !== RuntimeSessionEventType.ApprovalRequested)
      throw new Error('No approval yet');
    return event.approval;
  });

it('starts a session with the instructions of the agent', async () => {
  const session = await open({ instructions: 'Be brief' });

  expect(session.id).toBe(SESSION_ID);
  expect(newSession).toHaveBeenCalledWith(
    expect.objectContaining({
      cwd: FOLDER,
      systemPrompt: {
        mode: 'append',
        content: [{ type: 'text', text: 'Be brief' }],
      },
    }),
  );
});

it('resumes a session by its id', async () => {
  const session = await open({ sessionId: 'previous' });

  expect(session.id).toBe('previous');
  expect(resumeSession).toHaveBeenCalledWith(
    expect.objectContaining({ sessionId: 'previous', cwd: FOLDER }),
  );
  expect(newSession).not.toHaveBeenCalled();
});

it('tells why a session cannot be resumed', async () => {
  resumeSession.mockImplementation(() => {
    throw RequestError.internalError({ details: 'no such session' });
  });

  await expect(open({ sessionId: 'missing' })).rejects.toThrow(
    'no such session',
  );
  expect(stopAdapter).toHaveBeenCalledOnce();
});

it('stops an adapter that does not answer', async () => {
  const timeout = new AbortController();
  const timeoutSignal = vi
    .spyOn(AbortSignal, 'timeout')
    .mockReturnValue(timeout.signal);
  initialize.mockImplementation(() => new Promise(() => {}));
  const opening = open();
  await vi.waitFor(() => expect(initialize).toHaveBeenCalled());
  timeout.abort(new DOMException('', 'TimeoutError'));

  await expect(opening).rejects.toThrow('did not answer in time');
  expect(stopAdapter).toHaveBeenCalled();
  timeoutSignal.mockRestore();
});

it('reports a run once, even if its state is repeated', async () => {
  await open();
  await update({ sessionUpdate: 'state_update', state: 'idle' });
  await update({ sessionUpdate: 'state_update', state: 'running' });
  await update({ sessionUpdate: 'state_update', state: 'requires_action' });
  await update({ sessionUpdate: 'state_update', state: 'running' });
  await update(message('Hi'));
  await update(message('from a subagent'), 'child');
  for (let count = 0; count < 2; count += 1)
    await update({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'end_turn',
    });

  await vi.waitFor(() => expect(events).toHaveLength(5));
  expect(events).toEqual([
    { type: RuntimeSessionEventType.RunStarted },
    { type: RuntimeSessionEventType.RunWaiting },
    { type: RuntimeSessionEventType.RunResumed },
    {
      type: RuntimeSessionEventType.MessageChunk,
      messageId: 'answer',
      text: 'Hi',
    },
    {
      type: RuntimeSessionEventType.RunFinished,
      result: RunResult.Completed,
      reason: null,
    },
  ]);
});

it('reports the work in the background before the run ends', async () => {
  const background = [{ type: 'subagent' as const, sessionId: 'child' }];
  await open();
  await update({ sessionUpdate: 'state_update', state: 'running' });
  for (let count = 0; count < 2; count += 1)
    await update({ sessionUpdate: 'state_update', state: 'idle', background });
  await update({
    sessionUpdate: 'state_update',
    state: 'idle',
    background: [],
  });

  await vi.waitFor(() => expect(events).toHaveLength(4));
  expect(events).toEqual([
    { type: RuntimeSessionEventType.RunStarted },
    { type: RuntimeSessionEventType.BackgroundWork, isActive: true },
    {
      type: RuntimeSessionEventType.RunFinished,
      result: RunResult.Completed,
      reason: null,
    },
    { type: RuntimeSessionEventType.BackgroundWork, isActive: false },
  ]);
});

it('reports a run that starts by waiting for the user', async () => {
  await open();
  for (let count = 0; count < 2; count += 1)
    await update({ sessionUpdate: 'state_update', state: 'requires_action' });
  await update({
    sessionUpdate: 'state_update',
    state: 'idle',
    stopReason: 'cancelled',
  });

  await vi.waitFor(() => expect(events).toHaveLength(3));
  expect(events).toEqual([
    { type: RuntimeSessionEventType.RunStarted },
    { type: RuntimeSessionEventType.RunWaiting },
    {
      type: RuntimeSessionEventType.RunFinished,
      result: RunResult.Cancelled,
      reason: null,
    },
  ]);
});

it.each([
  [{ stopReason: 'cancelled' }, RunResult.Cancelled, null],
  [{ stopReason: 'refusal' }, RunResult.Failed, 'refusal'],
  [{ stopReason: 'error' }, RunResult.Failed, 'error'],
  [
    {
      stopReason: 'error',
      error: { code: -32603, message: 'Usage limit reached' },
    },
    RunResult.Failed,
    'Usage limit reached',
  ],
] as const)(
  'reports a run that ended with %j',
  async (outcome, result, reason) => {
    await open();
    await update({ sessionUpdate: 'state_update', state: 'running' });
    await update({
      sessionUpdate: 'state_update',
      state: 'idle',
      ...outcome,
    } as SessionUpdate);

    await vi.waitFor(() =>
      expect(events.at(-1)).toEqual({
        type: RuntimeSessionEventType.RunFinished,
        result,
        reason,
      }),
    );
  },
);

it('merges partial updates of an action', async () => {
  await open();
  const toolCallId = 'call';
  await update({
    sessionUpdate: 'tool_call_update',
    toolCallId,
    title: 'ls',
    status: 'in_progress',
  });
  await update({ sessionUpdate: 'tool_call_update', toolCallId, rawInput: {} });
  await update({
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'completed',
  });

  await vi.waitFor(() => expect(events).toHaveLength(2));
  expect(events.at(-1)).toEqual({
    type: RuntimeSessionEventType.Action,
    action: { id: toolCallId, title: 'ls', status: ActionStatus.Completed },
  });
});

it('passes the answer to an approval and offers only known options', async () => {
  const session = await open();
  const response = requestApproval();
  const { id, options } = await requestedApproval();

  expect(options).toEqual([
    { id: 'yes', name: 'Yes', kind: ApprovalOptionKind.ApproveOnce },
    { id: 'no', name: 'No', kind: ApprovalOptionKind.RejectOnce },
  ]);
  session.answerApproval(id, 'odd');
  session.answerApproval(id, 'no');

  expect(await response).toMatchObject({
    outcome: { outcome: 'selected', optionId: 'no' },
  });
  expect(events.at(-1)).toEqual({
    type: RuntimeSessionEventType.ApprovalClosed,
    approvalId: id,
  });
});

it('cancels an approval that offers nothing it knows', async () => {
  await open();

  expect(await requestApproval(undefined, [UNKNOWN_OPTION])).toMatchObject({
    outcome: { outcome: 'cancelled' },
  });
  expect(events).toEqual([]);
});

it('closes an approval that the runtime no longer needs', async () => {
  await open();
  const cancellation = new AbortController();
  const response = requestApproval(cancellation.signal);
  const { id } = await requestedApproval();
  cancellation.abort();

  expect(await response).toMatchObject({ outcome: { outcome: 'cancelled' } });
  expect(events.at(-1)).toEqual({
    type: RuntimeSessionEventType.ApprovalClosed,
    approvalId: id,
  });
});

it('asks the runtime to stop', async () => {
  const session = await open();
  await session.stop();

  await vi.waitFor(() =>
    expect(cancelSession).toHaveBeenCalledWith({ sessionId: SESSION_ID }),
  );
});

it('reports a crash, but not its own closing', async () => {
  const crashed = vi.fn();
  const crashedSession = await open();
  crashedSession.events.subscribe({ error: crashed });
  crashRuntime();
  await vi.waitFor(() =>
    expect(crashed).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('the adapter exited with code 1'),
      }),
    ),
  );

  // Ошибки ACP не выходят за порт.
  await expect(crashedSession.stop()).rejects.toThrow(
    RuntimeSessionFailedException,
  );

  const failed = vi.fn();
  const complete = vi.fn();
  const session = await open();
  session.events.subscribe({ error: failed, complete });
  await session.close();

  expect(complete).toHaveBeenCalledOnce();
  expect(failed).not.toHaveBeenCalled();
});
