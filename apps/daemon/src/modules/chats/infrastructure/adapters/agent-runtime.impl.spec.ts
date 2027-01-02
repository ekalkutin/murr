import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PermissionMode } from '@murr/contracts/server/agents';
import {
  RuntimeKind,
  type MachineAgentDto,
} from '@murr/contracts/server/machines';

import { KnownAgents } from '../../../agents/index.js';
import type { AgentConnection, AgentConnections } from '../../../mcp/index.js';
import {
  RuntimeSessionEventType,
  RuntimeSessionNotFoundException,
  RuntimeUpdatingException,
  type OpenRuntimeSessionUseCase,
  type RuntimeSessionEvent,
  type WaitForRuntimeUpdateUseCase,
} from '../../../runtime/index.js';
import {
  AgentEventType,
  PermissionsTightened,
  RuntimeSessionNotFound,
  RuntimeUpdating,
  type AgentEvent,
} from '../../application/ports/index.js';

import { AgentRuntimeImpl } from './agent-runtime.impl.js';

const runFinished = {
  type: RuntimeSessionEventType.RunFinished,
  result: 'completed',
  reason: null,
} as const;
const backgroundWork = (...workIds: string[]) =>
  ({ type: RuntimeSessionEventType.BackgroundWork, workIds }) as const;
const openSession = vi.fn<OpenRuntimeSessionUseCase['execute']>();
const setPermissionMode = vi.fn<(mode: PermissionMode) => Promise<void>>();
const mcp = {
  versionFor: vi.fn<AgentConnections['versionFor']>(),
  open: vi.fn<AgentConnections['open']>(),
};
const noServers: AgentConnection = {
  servers: [],
  needingSignIn: [],
  notFound: [],
  hasLostProgram: () => false,
  close: () => {},
};
const closeSession = vi.fn<() => Promise<void>>();
const sendToRuntime = vi.fn<(text: string) => Promise<void>>();
let personalFolder: string;
let project: string;
let agent: MachineAgentDto;
let agents: KnownAgents;
let runtime: AgentRuntimeImpl;
let runtimeEvents: Subject<RuntimeSessionEvent>;

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  personalFolder = mkdtempSync(join(tmpdir(), 'murr-agent-'));
  project = mkdtempSync(join(tmpdir(), 'murr-project-'));
  agent = {
    id: crypto.randomUUID(),
    name: 'Kitty',
    description: '',
    avatar: null,
    instructions: 'Be brief.',
    permissionMode: PermissionMode.Ask,
    runtimeKind: RuntimeKind.Codex,
    folders: [project, '/missing'],
  };
  agents = new KnownAgents();
  agents.replace([agent]);
  runtimeEvents = new Subject();
  mcp.versionFor.mockReturnValue('1');
  mcp.open.mockResolvedValue(noServers);
  sendToRuntime.mockResolvedValue();
  setPermissionMode.mockResolvedValue();
  closeSession.mockResolvedValue();
  openSession.mockImplementation(async () => ({
    id: 'session',
    events: runtimeEvents,
    send: sendToRuntime,
    stop: async () => {},
    answerApproval: () => {},
    answerQuestions: () => {},
    setPermissionMode,
    close: closeSession,
  }));
  runtime = new AgentRuntimeImpl(
    agents,
    { provide: async () => personalFolder, delete: async () => {} },
    mcp as unknown as AgentConnections,
    { execute: openSession } as unknown as OpenRuntimeSessionUseCase,
    {} as WaitForRuntimeUpdateUseCase,
  );
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(project, { recursive: true });
  rmSync(personalFolder, { recursive: true });
});

const open = (
  sessionId: string | null = null,
  instructionsHash: string | null = null,
  memoryHash: string | null = null,
) =>
  runtime.open({
    agentId: agent.id,
    sessionId,
    instructionsHash,
    memoryHash,
    signal: new AbortController().signal,
  });

const inProject = (path: string) => join(project, path);

/** Папка агента — `/work/app`, в фоне что-то осталось. */
const openWithBackgroundWork = async () => {
  const folder = inProject('/work/app');
  mkdirSync(folder, { recursive: true });
  agents.replace([{ ...agent, folders: [folder] }]);
  const session = await open();
  session.events.subscribe();
  runtimeEvents.next(backgroundWork('server'));
  expect(session.isOutdated).toBe(false);
  return session;
};

it('opens a session in the folder of the agent with its settings', async () => {
  await open('previous');

  expect(openSession).toHaveBeenCalledWith(
    RuntimeKind.Codex,
    expect.objectContaining({
      folder: personalFolder,
      additionalFolders: [project],
      permissionMode: PermissionMode.Ask,
      instructions: expect.stringMatching(/Kitty[^]*Be brief\.$/),
      sessionId: 'previous',
    }),
  );
});

it('tells the agent that its other chats share the folders', async () => {
  await open();

  const [, { instructions }] = openSession.mock.lastCall!;
  expect(instructions).toContain('Read a file again before you change it');
  expect(instructions).toContain('Do not switch branches');
});

it('gives the agent its MCP servers until the session ends', async () => {
  const servers = [{ type: 'http', name: 'murr-shop' }] as never;
  const close = vi.fn<() => void>();
  mcp.open.mockResolvedValue({
    ...noServers,
    servers,
    needingSignIn: ['murr-mail'],
    close,
  });
  const session = await open();
  await session.send('Hi');

  expect(openSession.mock.lastCall![1].mcpServers).toBe(servers);
  expect(sendToRuntime.mock.lastCall![0]).toMatch(/sign in.*murr-mail/);
  expect(close).not.toHaveBeenCalled();
  runtimeEvents.complete();
  expect(close).toHaveBeenCalled();
});

it('takes the keys of MCP servers back when the session did not open', async () => {
  const close = vi.fn<() => void>();
  mcp.open.mockResolvedValue({ ...noServers, close });
  openSession.mockRejectedValue(new Error('no runtime'));
  await expect(open()).rejects.toThrow('no runtime');
  expect(close).toHaveBeenCalled();
});

it('opens the session again when its MCP servers have changed', async () => {
  let hasLostProgram = false;
  mcp.open.mockResolvedValue({
    ...noServers,
    hasLostProgram: () => hasLostProgram,
  });
  const session = await openWithBackgroundWork();
  mcp.versionFor.mockReturnValue('2');
  // Фоновая работа ещё идёт, и без нужды её не прерываем.
  expect(session.isOutdated).toBe(false);
  hasLostProgram = true;
  expect(session.isOutdated).toBe(true);
  hasLostProgram = false;
  runtimeEvents.next(backgroundWork());
  expect(session.isOutdated).toBe(true);
});

it('tells the agent about its folders once in every session', async () => {
  const session = await open();
  await session.send('/compact');
  await session.send('Hi');
  await session.send('Again');

  const [command, first, second] = sendToRuntime.mock.calls.flat();
  expect(command).toBe('/compact');
  expect(first).toContain(project);
  expect(first).toContain('Not found now: /missing');
  expect(first).toMatch(/\n\nHi$/);
  expect(second).toBe('Again');
});

it('tells about the folders again when the message was not sent', async () => {
  const session = await open();
  sendToRuntime.mockRejectedValueOnce(new Error('closed'));
  await expect(session.send('Lost')).rejects.toThrow('closed');

  await session.send('Hi');
  expect(sendToRuntime.mock.lastCall![0]).toContain(project);
});

it.each([
  ['/compact', true],
  ['/compact keep src/app', true],
  ['/mcp:docs:search', true],
  ['/home/me/app does not build', false],
  ['/home/me/app', false],
  ['// a comment', false],
  ['/', false],
])('takes %j for a command: %s', async (text, isCommand) => {
  const session = await open();
  await session.send(text);

  const [sent] = sendToRuntime.mock.lastCall!;
  if (isCommand) expect(sent).toBe(text);
  else {
    expect(sent).toContain(project);
    expect(sent.endsWith(`\n\n${text}`)).toBe(true);
  }
});

it('is outdated once the settings have changed and the agent is free', async () => {
  const session = await open();
  session.events.subscribe();
  expect(session.isOutdated).toBe(false);

  await session.send('Hi');
  agents.replace([{ ...agent, instructions: 'Be kind.' }]);
  expect(session.isOutdated).toBe(false);

  runtimeEvents.next(backgroundWork('tests'));
  runtimeEvents.next(runFinished);
  expect(session.isOutdated).toBe(false);

  runtimeEvents.next(backgroundWork());
  expect(session.isOutdated).toBe(true);

  agents.replace([{ ...agent }]);
  expect(session.isOutdated).toBe(false);
});

it('sends changed instructions once, with the next message', async () => {
  const session = await open();
  const { instructionsHash } = session;
  await session.send('Hi');
  expect(sendToRuntime.mock.lastCall![0]).not.toContain('<murr-instructions>');

  // Сессию с фоновой работой заново не открывают.
  runtimeEvents.next(backgroundWork('server'));
  agents.replace([{ ...agent, instructions: 'Be kind.' }]);
  await session.send('/compact');
  expect(sendToRuntime.mock.lastCall![0]).toBe('/compact');
  sendToRuntime.mockRejectedValueOnce(new Error('closed'));
  await expect(session.send('Lost')).rejects.toThrow('closed');
  expect(session.instructionsHash).toBe(instructionsHash);

  await session.send('Second');
  const [text] = sendToRuntime.mock.lastCall!;
  expect(text).toMatch(
    /<murr-instructions>[^]*Kitty[^]*Be kind\.[^]*\n\nSecond$/,
  );
  expect(text).not.toContain('Be brief.');
  expect(session.instructionsHash).not.toBe(instructionsHash);

  await session.send('Third');
  expect(sendToRuntime.mock.lastCall![0]).toBe('Third');
});

describe('AGENTS.md of the personal folder', () => {
  const write = (text: string, name = 'AGENTS.md') =>
    writeFileSync(join(personalFolder, name), text);
  const instructions = () => openSession.mock.lastCall![1].instructions;

  it('comes to Codex with the instructions and again when it has changed', async () => {
    write('Use tabs.');
    const session = await open();
    expect(instructions()).toMatch(/Use tabs\.[^]*Be brief\.$/);

    await session.send('Hi');
    expect(sendToRuntime.mock.lastCall![0]).not.toContain('Use tabs.');
    write('Use spaces.');
    await session.send('And now?');
    expect(sendToRuntime.mock.lastCall![0]).toContain('Use spaces.');
  });

  it('is left to Claude, which reads its own files', async () => {
    write('Use tabs.');
    agents.replace([{ ...agent, runtimeKind: RuntimeKind.ClaudeCode }]);
    await open();
    expect(instructions()).not.toContain('Use tabs.');
  });
});

it('repeats folders and instructions after the history was compacted', async () => {
  const session = await open();
  const received: AgentEvent[] = [];
  session.events.subscribe((event) => received.push(event));
  await session.send('Hi');

  runtimeEvents.next({ type: RuntimeSessionEventType.HistoryCompacted });
  expect(session.instructionsHash).toBeNull();
  expect(received).toEqual([{ type: AgentEventType.InstructionsForgotten }]);

  await session.send('Second');
  const [text] = sendToRuntime.mock.lastCall!;
  expect(text).toContain(project);
  expect(text).toMatch(/<murr-instructions>[^]*Be brief\.[^]*\n\nSecond$/);

  await session.send('Third');
  expect(sendToRuntime.mock.lastCall![0]).toBe('Third');
});

it('repeats them too when the history was compacted during sending', async () => {
  const session = await open();
  sendToRuntime.mockImplementationOnce(async () => {
    runtimeEvents.next({ type: RuntimeSessionEventType.HistoryCompacted });
  });
  await session.send('Hi');
  await session.send('Second');

  expect(sendToRuntime.mock.lastCall![0]).toContain('<murr-instructions>');
  expect(sendToRuntime.mock.lastCall![0]).toContain(project);
});

it('remembers which instructions a continued session has got', async () => {
  const { instructionsHash } = await open();
  const isSent = async (known: string | null) => {
    const session = await open('previous', known);
    await session.send('Hi');
    return sendToRuntime.mock.lastCall![0].includes('<murr-instructions>');
  };

  expect(await isSent(instructionsHash)).toBe(false);
  expect(await isSent(null)).toBe(true);
  agents.replace([{ ...agent, instructions: '' }]);
  expect(await isSent(instructionsHash)).toBe(true);
});

it.each([
  ['its parent is left', ['/work'], false],
  ['it is written in another way', ['/work/app/', '/other'], false],
  ['only a name like it is left', ['/work/app2', '/work/ap'], true],
  ['only a folder inside it is left', ['/work/app/src'], true],
  ['another one is left', ['/other'], true],
])('knows whether a folder is taken away: %s', async (_, folders, isLost) => {
  const session = await openWithBackgroundWork();

  agents.replace([{ ...agent, folders: folders.map(inProject) }]);

  expect(session.isOutdated).toBe(isLost);
});

it('keeps the background work while the agent is missing from the list', async () => {
  const session = await openWithBackgroundWork();

  agents.replace([]);

  expect(session.isOutdated).toBe(false);
});

it('is outdated without waiting for the background once a folder is taken away', async () => {
  const session = await open();
  session.events.subscribe();
  await session.send('Start a server');
  runtimeEvents.next(backgroundWork('server'));

  agents.replace([{ ...agent, folders: ['/missing'] }]);
  // Сообщение дополнит идущий run, обрывать его нельзя.
  expect(session.isOutdated).toBe(false);

  runtimeEvents.next(runFinished);
  expect(session.isOutdated).toBe(true);

  agents.replace([{ ...agent, folders: [...agent.folders, '/new'] }]);
  expect(session.isOutdated).toBe(false);
  // Эта папка агенту и так не досталась.
  agents.replace([{ ...agent, folders: [project] }]);
  expect(session.isOutdated).toBe(false);

  runtimeEvents.next(backgroundWork());
  expect(session.isOutdated).toBe(true);
});

it('remembers when the work in the background ended', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const session = await open();
  runtimeEvents.next(backgroundWork('tests'));
  vi.setSystemTime(Date.now() + 2 * 60 * 60_000);
  runtimeEvents.next(backgroundWork());

  expect(session.isFree).toBe(true);
  expect(session.lastActiveAt).toBe(Date.now());
});

it('asks for permissions at once, even while the agent works', async () => {
  agents.replace([{ ...agent, permissionMode: PermissionMode.Auto }]);
  const session = await open();
  session.events.subscribe();
  await session.send('Start a server');
  runtimeEvents.next(backgroundWork('server'));
  expect(setPermissionMode).not.toHaveBeenCalled();
  const changed = Promise.withResolvers<void>();
  setPermissionMode.mockReturnValue(changed.promise);

  agents.replace([{ ...agent, permissionMode: PermissionMode.Ask }]);
  await vi.waitFor(() =>
    expect(setPermissionMode).toHaveBeenCalledExactlyOnceWith(
      PermissionMode.Ask,
    ),
  );
  expect(session.isOutdated).toBe(false);

  const sending = session.send('Again');
  await new Promise(setImmediate);
  expect(sendToRuntime).toHaveBeenCalledOnce();
  changed.resolve();
  await sending;
  expect(sendToRuntime).toHaveBeenCalledTimes(2);
});

it('asks for permissions when the user changed it while the session was opening', async () => {
  agents.replace([{ ...agent, permissionMode: PermissionMode.Auto }]);
  const opening = open();
  await vi.waitFor(() => expect(openSession).toHaveBeenCalled());
  agents.replace([agent]);

  await (await opening).send('Hi');

  expect(setPermissionMode).toHaveBeenCalledExactlyOnceWith(PermissionMode.Ask);
});

it('stops an agent that goes on without asking', async () => {
  agents.replace([{ ...agent, permissionMode: PermissionMode.Auto }]);
  const session = await open();
  const onError = vi.fn<(error: unknown) => void>();
  session.events.subscribe({ error: onError });
  setPermissionMode.mockRejectedValue(new Error('not supported'));

  agents.replace([agent]);

  await vi.waitFor(() =>
    expect(onError).toHaveBeenCalledExactlyOnceWith(
      expect.any(PermissionsTightened),
    ),
  );
  expect(closeSession).toHaveBeenCalled();
  await expect(session.send('Again')).rejects.toThrow('not supported');
  expect(sendToRuntime).not.toHaveBeenCalled();
});

it('leaves the session alone once it is closed', async () => {
  const session = await open();
  await session.close();

  agents.replace([{ ...agent, permissionMode: PermissionMode.Auto }]);

  expect(setPermissionMode).not.toHaveBeenCalled();
});

it('does not pass the work in the background to the chat', async () => {
  const events: AgentEvent[] = [];
  (await open()).events.subscribe((event) => events.push(event));

  runtimeEvents.next({
    type: RuntimeSessionEventType.BackgroundWork,
    workIds: ['tests'],
  });
  runtimeEvents.next({
    type: RuntimeSessionEventType.RunFinished,
    result: 'failed',
    reason: 'Usage limit reached',
  });

  expect(events).toEqual([
    {
      type: 'run-finished',
      result: { status: 'failed', failureReason: 'Usage limit reached' },
    },
  ]);
});

it('waits for an agent that the server has not told about yet', async () => {
  agents.replace([]);
  const opening = open();
  agents.replace([agent]);
  await expect(opening).resolves.toMatchObject({ id: 'session' });

  vi.useFakeTimers();
  agents.replace([]);
  const failing = expect(open()).rejects.toThrow('does not work on this');
  await vi.advanceTimersByTimeAsync(10_000);
  await failing;
});

it('tells a lost session and an update from other failures', async () => {
  openSession.mockRejectedValueOnce(new RuntimeSessionNotFoundException('x'));
  await expect(open('x')).rejects.toThrow(RuntimeSessionNotFound);

  const updating = new RuntimeUpdatingException(RuntimeKind.Codex);
  openSession.mockRejectedValueOnce(updating);
  await expect(open()).rejects.toThrow(RuntimeUpdating);

  const session = await open();
  sendToRuntime.mockRejectedValue(updating);
  await expect(session.send('Hi')).rejects.toThrow(RuntimeUpdating);
});

describe('the memory', () => {
  const save = (text: string, file = 'MEMORY.md') => {
    mkdirSync(join(personalFolder, 'memory'), { recursive: true });
    writeFileSync(join(personalFolder, 'memory', file), text);
  };
  const lastSent = () => sendToRuntime.mock.lastCall![0];

  it('comes with the first message and then only when it has changed', async () => {
    save('Likes tea');
    const session = await open();
    await session.send('/compact');
    expect(lastSent()).toBe('/compact');

    await session.send('Hi');
    expect(lastSent()).toMatch(
      /<murr-memory>[^]*Likes tea\n<\/murr-memory>\n\nHi$/,
    );
    await session.send('Again');
    expect(lastSent()).toBe('Again');

    save('Likes coffee');
    await session.send('Third');
    expect(lastSent()).toMatch(/Likes coffee[^]*\n\nThird$/);
    expect(lastSent()).not.toContain('<murr-folders>');
  });

  it('comes again when the message was not sent or the history was compacted', async () => {
    save('Likes tea');
    const session = await open();
    sendToRuntime.mockRejectedValueOnce(new Error('closed'));
    await expect(session.send('Lost')).rejects.toThrow('closed');
    expect(session.memoryHash).toBeNull();

    await session.send('Hi');
    expect(lastSent()).toContain('Likes tea');
    expect(session.memoryHash).not.toBeNull();

    runtimeEvents.next({ type: RuntimeSessionEventType.HistoryCompacted });
    expect(session.memoryHash).toBeNull();
    await session.send('Again');
    expect(lastSent()).toContain('Likes tea');
  });

  it('does not come again in a continued session', async () => {
    save('Likes tea');
    const session = await open();
    await session.send('Hi');

    const continued = await open('previous', null, session.memoryHash);
    await continued.send('Again');

    expect(lastSent()).not.toContain('<murr-memory>');
  });

  it('tells the agent that the memory was erased', async () => {
    save('Likes tea');
    const session = await open();
    await session.send('Hi');
    save('');

    await session.send('Again');

    expect(lastSent()).toContain('Your memory was erased');
    expect(session.memoryHash).toBeNull();
  });

  it('sends the message without a memory that cannot be read', async () => {
    save('Likes tea');
    const session = await open();
    await session.send('Hi');
    const { memoryHash } = session;
    rmSync(join(personalFolder, 'memory'), { recursive: true });
    symlinkSync(project, join(personalFolder, 'memory'));

    await session.send('Again');

    expect(lastSent()).toBe('Again');
    expect(session.memoryHash).toBe(memoryHash);
  });
});

it('opens the session again once the skills have changed', async () => {
  const session = await open();
  expect(session.isOutdated).toBe(false);

  const skill = join(personalFolder, '.claude/skills/pdf');
  mkdirSync(skill, { recursive: true });
  expect(session.isOutdated).toBe(false);

  writeFileSync(
    join(skill, '.murr-skill.json'),
    JSON.stringify({
      name: 'pdf',
      description: 'Reads PDF',
      allowedTools: [],
      hasHooks: false,
      source: { owner: 'ann', repo: 'kit', commit: 'a'.repeat(40), path: '' },
      installedAt: new Date().toISOString(),
    }),
  );
  expect(session.isOutdated).toBe(true);
});
