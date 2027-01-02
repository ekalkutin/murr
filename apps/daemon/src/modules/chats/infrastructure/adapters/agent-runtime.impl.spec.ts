import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PermissionMode } from '@murr/contracts/server/agents';
import {
  RuntimeKind,
  type MachineAgentDto,
} from '@murr/contracts/server/machines';

import { KnownAgents } from '../../../agents/index.js';
import {
  RuntimeSessionEventType,
  RuntimeSessionNotFoundException,
  RuntimeUpdatingException,
  type OpenRuntimeSessionUseCase,
  type RuntimeSessionEvent,
  type WaitForRuntimeUpdateUseCase,
} from '../../../runtime/index.js';
import {
  RuntimeSessionNotFound,
  RuntimeUpdating,
  type AgentEvent,
} from '../../application/ports/index.js';

import { AgentRuntimeImpl } from './agent-runtime.impl.js';

const PERSONAL_FOLDER = '/home/ann/Murr/agent';
const openSession = vi.fn<OpenRuntimeSessionUseCase['execute']>();
const sendToRuntime = vi.fn<(text: string) => Promise<void>>();
let project: string;
let agent: MachineAgentDto;
let agents: KnownAgents;
let runtime: AgentRuntimeImpl;
let runtimeEvents: Subject<RuntimeSessionEvent>;

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  project = mkdtempSync(join(tmpdir(), 'murr-project-'));
  agent = {
    id: crypto.randomUUID(),
    name: 'Kitty',
    instructions: 'Be brief.',
    permissionMode: PermissionMode.Ask,
    runtimeKind: RuntimeKind.Codex,
    folders: [project, '/missing'],
  };
  agents = new KnownAgents();
  agents.replace([agent]);
  runtimeEvents = new Subject();
  sendToRuntime.mockResolvedValue();
  openSession.mockImplementation(async () => ({
    id: 'session',
    events: runtimeEvents,
    send: sendToRuntime,
    stop: async () => {},
    answerApproval: () => {},
    answerQuestions: () => {},
    close: async () => {},
  }));
  runtime = new AgentRuntimeImpl(
    agents,
    { provide: async () => PERSONAL_FOLDER, delete: async () => {} },
    { execute: openSession } as unknown as OpenRuntimeSessionUseCase,
    {} as WaitForRuntimeUpdateUseCase,
  );
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(project, { recursive: true });
});

const open = (sessionId: string | null = null) =>
  runtime.open({
    agentId: agent.id,
    sessionId,
    signal: new AbortController().signal,
  });

it('opens a session in the folder of the agent with its settings', async () => {
  await open('previous');

  expect(openSession).toHaveBeenCalledWith(
    RuntimeKind.Codex,
    expect.objectContaining({
      folder: PERSONAL_FOLDER,
      additionalFolders: [project],
      permissionMode: PermissionMode.Ask,
      instructions: expect.stringMatching(/Kitty[^]*Be brief\.$/),
      sessionId: 'previous',
    }),
  );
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

it('is outdated once the settings have changed and the agent is free', async () => {
  const session = await open();
  session.events.subscribe();
  expect(session.isOutdated).toBe(false);

  await session.send('Hi');
  agents.replace([{ ...agent, permissionMode: PermissionMode.Auto }]);
  expect(session.isOutdated).toBe(false);

  runtimeEvents.next({
    type: RuntimeSessionEventType.BackgroundWork,
    workIds: ['tests'],
  });
  runtimeEvents.next({
    type: RuntimeSessionEventType.RunFinished,
    result: 'completed',
    reason: null,
  });
  expect(session.isOutdated).toBe(false);

  runtimeEvents.next({
    type: RuntimeSessionEventType.BackgroundWork,
    workIds: [],
  });
  expect(session.isOutdated).toBe(true);

  agents.replace([{ ...agent }]);
  expect(session.isOutdated).toBe(false);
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
