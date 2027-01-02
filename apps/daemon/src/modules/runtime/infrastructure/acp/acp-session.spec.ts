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

import { PermissionMode } from '@murr/contracts/server/agents';

import {
  RuntimeSessionFailedException,
  RuntimeSessionNotFoundException,
} from '../../application/exceptions/index.js';
import {
  ActionStatus,
  ApprovalOptionKind,
  RunResult,
  RuntimeSessionEventType,
  type RuntimeSessionEvent,
} from '../../application/ports/index.js';

import { AcpSession, type AcpProfile } from './acp-session.js';

const SESSION_ID = 'session';
const PROFILE = {
  permissionModes: {
    [PermissionMode.Ask]: 'careful',
    [PermissionMode.Auto]: 'bold',
  },
};
const FOLDER = '/project';

const FOREVER_OPTION = {
  optionId: 'always',
  name: 'Always',
  kind: 'allow_always',
};
const UNKNOWN_OPTION = { optionId: 'odd', name: 'Odd', kind: '_custom' };
const OPTIONS = [
  { optionId: 'yes', name: 'Yes', kind: 'allow_once' },
  { optionId: 'no', name: 'No', kind: 'reject_once' },
  FOREVER_OPTION,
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
const setConfigOption = vi.fn();
const stopAdapter = vi.fn();
const initialize = vi.fn();
/** Режим, в котором адаптер открыл сессию. */
let acceptedMode: string;
let events: RuntimeSessionEvent[];
let runtime: AgentContext;
let crashRuntime: () => void;

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  events = [];
  acceptedMode = PROFILE.permissionModes[PermissionMode.Ask];
  stopAdapter.mockResolvedValue({
    hasEnded: true,
    outcome: 'exited with code 1',
  });
});

const configOptions = () => [
  {
    configId: 'mode',
    type: 'select' as const,
    name: 'Mode',
    currentValue: acceptedMode,
    options: [{ value: acceptedMode, name: acceptedMode }],
  },
];

const open = async (options = {}, profile: AcpProfile = PROFILE) => {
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
      return { sessionId: SESSION_ID, configOptions: configOptions() };
    })
    .onRequest(methods.agent.session.resume, ({ params }) => {
      resumeSession(params);
      return { configOptions: configOptions() };
    })
    .onRequest(methods.agent.session.setConfigOption, ({ params }) => {
      setConfigOption(params);
      return { configOptions: configOptions() };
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
      stop: stopAdapter,
    },
    profile,
    { folder: FOLDER, permissionMode: PermissionMode.Ask, ...options },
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

it('tells a lost session from other failures', async () => {
  resumeSession.mockImplementation(() => {
    throw RequestError.sessionNotFound('missing');
  });

  await expect(open({ sessionId: 'missing' })).rejects.toThrow(
    RuntimeSessionNotFoundException,
  );
});

it.each([undefined, 'previous'])(
  'sets the permission mode and all folders, session to resume: %s',
  async (sessionId) => {
    acceptedMode = 'bold';
    await open({
      sessionId,
      permissionMode: PermissionMode.Auto,
      additionalFolders: ['/other'],
    });

    expect(sessionId ? resumeSession : newSession).toHaveBeenCalledWith(
      expect.objectContaining({
        additionalDirectories: ['/other'],
        configOptions: [{ configId: 'mode', type: 'id', value: 'bold' }],
      }),
    );
  },
);

it('does not work without asking when the user expects to be asked', async () => {
  acceptedMode = 'bold';

  await expect(open()).rejects.toThrow('works in the mode "bold"');
  expect(stopAdapter).toHaveBeenCalled();
});

it('changes the permission mode of an open session', async () => {
  acceptedMode = 'bold';
  const session = await open({ permissionMode: PermissionMode.Auto });
  acceptedMode = 'careful';
  await session.setPermissionMode(PermissionMode.Ask);

  expect(setConfigOption).toHaveBeenCalledWith({
    sessionId: SESSION_ID,
    configId: 'mode',
    type: 'id',
    value: 'careful',
  });

  acceptedMode = 'bold';
  await expect(session.setPermissionMode(PermissionMode.Ask)).rejects.toThrow(
    'works in the mode "bold"',
  );
});

it('refuses to go on when stricter permissions would wait for the next run', async () => {
  acceptedMode = 'bold';
  const session = await open(
    { permissionMode: PermissionMode.Auto },
    { ...PROFILE, appliesModeToNextRun: true },
  );
  const background = [{ type: 'terminal' as const, terminalId: 'server' }];
  await update({ sessionUpdate: 'state_update', state: 'running' });
  await vi.waitFor(() => expect(events).toHaveLength(1));

  await expect(session.setPermissionMode(PermissionMode.Ask)).rejects.toThrow(
    'the work was stopped',
  );

  await update({ sessionUpdate: 'state_update', state: 'idle', background });
  await vi.waitFor(() => expect(events).toHaveLength(3));
  acceptedMode = 'careful';
  await session.setPermissionMode(PermissionMode.Ask);
});

it('does not wait for the word of a run that has already been asked for', async () => {
  acceptedMode = 'bold';
  const profile = { ...PROFILE, appliesModeToNextRun: true };
  const session = await open({ permissionMode: PermissionMode.Auto }, profile);
  const tighten = () => {
    acceptedMode = 'careful';
    return session.setPermissionMode(PermissionMode.Ask);
  };

  const sending = session.send('hi');
  await expect(tighten()).rejects.toThrow('the work was stopped');
  await sending;
  await expect(tighten()).rejects.toThrow('the work was stopped');

  await update({ sessionUpdate: 'state_update', state: 'running' });
  await update({ sessionUpdate: 'state_update', state: 'idle' });
  await vi.waitFor(() => expect(events).toHaveLength(2));
  await tighten();
});

it('expects no new run after a message to the run that goes on', async () => {
  acceptedMode = 'bold';
  const profile = { ...PROFILE, appliesModeToNextRun: true };
  const session = await open({ permissionMode: PermissionMode.Auto }, profile);
  await update({ sessionUpdate: 'state_update', state: 'running' });
  await vi.waitFor(() => expect(events).toHaveLength(1));

  await session.send('and one more thing');
  await update({ sessionUpdate: 'state_update', state: 'idle' });
  await vi.waitFor(() => expect(events).toHaveLength(2));

  acceptedMode = 'careful';
  await session.setPermissionMode(PermissionMode.Ask);
});

it('tells that processes are left after closing', async () => {
  const session = await open();
  stopAdapter.mockResolvedValue({ hasEnded: false, outcome: 'did not stop' });

  await expect(session.close()).rejects.toThrow('did not stop');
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

it('reports only a finished compaction of the history', async () => {
  await open();
  for (const status of ['in_progress', 'failed', 'completed'] as const)
    await update({
      sessionUpdate: 'compaction_update',
      compactionId: 'compaction',
      status,
    });

  await vi.waitFor(() => expect(events).not.toHaveLength(0));
  expect(events).toEqual([{ type: RuntimeSessionEventType.HistoryCompacted }]);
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
    {
      type: RuntimeSessionEventType.BackgroundWork,
      workIds: ['subagent:child'],
    },
    {
      type: RuntimeSessionEventType.RunFinished,
      result: RunResult.Completed,
      reason: null,
    },
    { type: RuntimeSessionEventType.BackgroundWork, workIds: [] },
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

it('passes the answer to an approval and offers only what is about this request', async () => {
  const session = await open();
  const response = requestApproval();
  const { id, options } = await requestedApproval();

  expect(options).toEqual([
    { id: 'yes', name: 'Yes', kind: ApprovalOptionKind.Approve },
    { id: 'no', name: 'No', kind: ApprovalOptionKind.Reject },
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

const requestPermission = (request: object) =>
  runtime.request(methods.client.session.requestPermission, {
    sessionId: SESSION_ID,
    options: OPTIONS,
    ...request,
  } as never);

it.each([
  ['a command', { type: 'command', command: 'rm -rf build', cwd: FOLDER }],
  [
    'the input of an action',
    {
      type: 'tool_call',
      toolCall: { toolCallId: 'call', rawInput: { command: 'rm -rf build' } },
    },
  ],
])(
  'puts the command itself in the title, taken from %s',
  async (_, subject) => {
    await open();
    void requestPermission({
      title: 'Run command?',
      description: 'Shows the files: ls\n\nls -la',
      subject,
    });

    expect(await requestedApproval()).toMatchObject({
      title: 'rm -rf build',
      description: 'Reason: Shows the files: ls\nls -la',
    });
  },
);

it.each([
  [
    'network access',
    'Allow network access?',
    {
      title: 'https network access to example.com',
      rawInput: { command: 'curl x\nrm y', url: 'https://example.com' },
    },
    'https network access to example.com\n\ncurl x\nrm y\n\nhttps://example.com',
  ],
  [
    'a tool named as a command',
    'Use tool?',
    { title: 'Use tool?', rawInput: { command: 'rm -rf build' } },
    'rm -rf build',
  ],
  [
    'a link of an MCP server',
    'Open MCP server URL?',
    {
      title: 'MCP server requests to open a URL',
      rawInput: { serverName: 'shop', url: 'https://example.com/pay' },
    },
    'MCP server requests to open a URL\n\nshop\n\nhttps://example.com/pay',
  ],
  [
    'a plan',
    'Ready to code?',
    { title: 'Plan', rawInput: { plan: '1. Delete all' } },
    'Plan\n\n1. Delete all',
  ],
  [
    'wider permissions',
    'Grant permissions?',
    { title: 'Permissions', rawInput: { permissions: { network: true } } },
    'Permissions\n\n{\n  "network": true\n}',
  ],
])('shows all of %s', async (_, title, toolCall, description) => {
  await open();
  void requestPermission({
    title,
    subject: {
      type: 'tool_call',
      toolCall: { toolCallId: 'call', ...toolCall },
    },
  });

  expect(await requestedApproval()).toMatchObject({ title, description });
});

it.each(['request', 'action'])(
  'shows the full path of the file to change, known from the %s',
  async (source) => {
    await open();
    const locations = [{ path: '/project/src/a.ts' }, { path: '/etc/hosts' }];
    await update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'call',
      title: 'Edit files',
      ...(source === 'action' && { locations }),
    });
    void runtime.request(methods.client.session.requestPermission, {
      sessionId: SESSION_ID,
      title: 'Make edits?',
      options: OPTIONS,
      subject: {
        type: 'tool_call',
        toolCall: {
          toolCallId: 'call',
          ...(source === 'request' && { locations }),
        },
      },
    });

    expect((await requestedApproval()).description).toBe(
      'Edit files\n\n/project/src/a.ts\n/etc/hosts',
    );
  },
);

it.each([
  {
    runtime: 'Claude',
    action: { name: 'mcp__murr-shop__delete_order', rawInput: {} },
    toolCall: {
      name: 'mcp__murr-shop__delete_order',
      rawInput: { orderId: 'A-17' },
    },
  },
  {
    runtime: 'Codex',
    action: {
      rawInput: {
        server: 'murr-shop',
        tool: 'delete_order',
        arguments: { orderId: 'A-17' },
      },
      _meta: { is_mcp_tool_call: true },
    },
    toolCall: {},
  },
])(
  'shows what $runtime calls an MCP tool with',
  async ({ action, toolCall }) => {
    await open();
    await update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'call',
      title: 'murr-shop: delete_order',
      ...action,
    });
    void runtime.request(methods.client.session.requestPermission, {
      sessionId: SESSION_ID,
      title: 'Run MCP tool?',
      options: OPTIONS,
      subject: {
        type: 'tool_call',
        toolCall: { toolCallId: 'call', ...toolCall },
      },
    });

    expect((await requestedApproval()).description).toBe(
      'murr-shop: delete_order\n\n{\n  "orderId": "A-17"\n}',
    );
  },
);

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

const askQuestions = (properties: object, signal?: AbortSignal) =>
  runtime.request(
    methods.client.elicitation.create,
    {
      sessionId: SESSION_ID,
      mode: 'form',
      message: 'Which database?',
      requestedSchema: { type: 'object', properties } as never,
    },
    { cancellationSignal: signal },
  );

const askedQuestions = () =>
  vi.waitFor(() => {
    const event = events.at(-1);
    if (event?.type !== RuntimeSessionEventType.QuestionsAsked)
      throw new Error('No questions yet');
    return event;
  });

it('passes the questions of the agent and the answers of the user', async () => {
  const session = await open();
  const response = askQuestions({
    question_0: {
      type: 'string',
      title: 'Database',
      oneOf: [
        { const: 'pg', title: 'PostgreSQL', description: 'Needs a server' },
        { const: 'sqlite', title: 'SQLite' },
      ],
    },
    question_0_custom: { type: 'string' },
  });
  const { formId, questions } = await askedQuestions();

  expect(questions).toEqual([
    {
      id: 'question_0',
      header: 'Database',
      text: 'Which database?',
      options: [
        { label: 'PostgreSQL', description: 'Needs a server' },
        { label: 'SQLite', description: null },
      ],
      multiSelect: false,
      allowsOwnAnswer: true,
    },
  ]);
  session.answerQuestions(formId, [
    { questionId: 'question_0', selected: ['SQLite'], text: null },
  ]);

  expect(await response).toEqual({
    action: 'accept',
    content: { question_0: 'sqlite' },
  });
  expect(events.at(-1)).toEqual({
    type: RuntimeSessionEventType.QuestionsClosed,
    formId,
  });
});

it('lets the agent go on when the user skips its questions', async () => {
  const session = await open();
  const response = askQuestions({ name: { type: 'string' } });
  const { formId } = await askedQuestions();
  session.answerQuestions(formId, null);

  expect(await response).toEqual({ action: 'decline' });
});

it('closes questions that the runtime no longer needs', async () => {
  await open();
  const cancellation = new AbortController();
  const response = askQuestions(
    { name: { type: 'string' } },
    cancellation.signal,
  );
  await askedQuestions();
  cancellation.abort();

  expect(await response).toEqual({ action: 'cancel' });
  expect(events.at(-1)?.type).toBe(RuntimeSessionEventType.QuestionsClosed);
});

it('asks the runtime to stop', async () => {
  const session = await open();
  await session.stop();

  await vi.waitFor(() =>
    expect(cancelSession).toHaveBeenCalledWith({ sessionId: SESSION_ID }),
  );
});

it('writes how the adapter ended into the log, but not what it printed', async () => {
  const warn = vi.spyOn(Logger.prototype, 'warn');
  await open();
  crashRuntime();

  await vi.waitFor(() => expect(warn).toHaveBeenCalled());
  const logged = warn.mock.calls.flat().join();
  expect(logged).toContain('exited with code 1');
  expect(logged).not.toContain('Secret plan');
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
