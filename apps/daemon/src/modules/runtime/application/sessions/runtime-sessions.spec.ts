import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeUpdatingException } from '../exceptions/index.js';
import {
  ApprovalOptionKind,
  RunResult,
  RuntimeSessionEventType,
  type RuntimeLock,
  type RuntimeLocks,
  type RuntimeSession,
  type RuntimeSessionEvent,
} from '../ports/index.js';

import { RuntimeSessions } from './runtime-sessions.js';

const kind = RuntimeKind.Codex;
const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

const runStarted = { type: RuntimeSessionEventType.RunStarted } as const;
const runFinished = {
  type: RuntimeSessionEventType.RunFinished,
  result: RunResult.Completed,
  reason: null,
} as const;
const backgroundWork = (...workIds: string[]) =>
  ({ type: RuntimeSessionEventType.BackgroundWork, workIds }) as const;

/** Те же правила, что у настоящих, но без файлов. */
class LocksInMemory implements RuntimeLocks {
  public workers = 0;
  public isUpdating = false;

  public lockForWork(): RuntimeLock | null {
    if (this.isUpdating) return null;
    this.workers += 1;
    return { release: () => (this.workers -= 1) };
  }

  public lockForUpdate(): RuntimeLock | null {
    if (this.isUpdating || this.workers > 0) return null;
    this.isUpdating = true;
    return { release: () => (this.isUpdating = false) };
  }
}

let locks: LocksInMemory;
let sessions: RuntimeSessions;
let runtimeEvents: Subject<RuntimeSessionEvent>;
const send = vi.fn<RuntimeSession['send']>();
const close = vi.fn<RuntimeSession['close']>();

const openSession = () =>
  sessions.open(kind, async () => ({
    id: 'session',
    events: runtimeEvents,
    send,
    stop: async () => {},
    answerApproval: () => {},
    answerQuestions: () => {},
    setPermissionMode: async () => {},
    close,
  }));

const openIdleSession = async () => {
  const session = await openSession();
  vi.advanceTimersByTime(10 * SECOND_MS);
  expect(locks.workers).toBe(0);
  return session;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  Logger.overrideLogger(false);
  send.mockResolvedValue();
  close.mockImplementation(async () => runtimeEvents.complete());
  locks = new LocksInMemory();
  sessions = new RuntimeSessions(locks);
  runtimeEvents = new Subject();
});

afterEach(() => vi.useRealTimers());

it('works from the message to the end of the run', async () => {
  const session = await openIdleSession();

  const sending = session.send('hi');
  expect(locks.workers).toBe(1);
  await sending;
  expect(locks.workers).toBe(1);

  runtimeEvents.next(runStarted);
  runtimeEvents.next({ type: RuntimeSessionEventType.RunWaiting });
  vi.advanceTimersByTime(24 * HOUR_MS);
  expect(locks.workers).toBe(1);

  runtimeEvents.next(runFinished);
  expect(locks.workers).toBe(0);
});

it('works while an approval waits for an answer', async () => {
  await openIdleSession();

  runtimeEvents.next({
    type: RuntimeSessionEventType.ApprovalRequested,
    approval: {
      id: 'approval',
      title: 'Run a command',
      description: null,
      options: [{ id: 'yes', name: 'Yes', kind: ApprovalOptionKind.Approve }],
    },
  });
  expect(locks.workers).toBe(1);

  runtimeEvents.next({
    type: RuntimeSessionEventType.ApprovalClosed,
    approvalId: 'approval',
  });
  expect(locks.workers).toBe(0);
});

it('works while questions wait for an answer, even after the run', async () => {
  await openIdleSession();

  runtimeEvents.next(runStarted);
  runtimeEvents.next({
    type: RuntimeSessionEventType.QuestionsAsked,
    formId: 'form',
    questions: [],
  });
  runtimeEvents.next(runFinished);
  expect(locks.workers).toBe(1);

  runtimeEvents.next({
    type: RuntimeSessionEventType.QuestionsClosed,
    formId: 'form',
  });
  expect(locks.workers).toBe(0);
});

it('works on its own, without a message', async () => {
  await openIdleSession();

  runtimeEvents.next(runStarted);
  expect(locks.workers).toBe(1);
  runtimeEvents.next(runFinished);
  expect(locks.workers).toBe(0);
});

it('works in the background, but not forever', async () => {
  await openIdleSession();

  runtimeEvents.next(runStarted);
  runtimeEvents.next(backgroundWork('tests'));
  runtimeEvents.next(runFinished);
  expect(locks.workers).toBe(1);
  runtimeEvents.next(backgroundWork());
  vi.advanceTimersByTime(MINUTE_MS);
  expect(locks.workers).toBe(0);

  runtimeEvents.next(backgroundWork('tests'));
  vi.advanceTimersByTime(4 * HOUR_MS - 1);
  expect(locks.workers).toBe(1);
  vi.advanceTimersByTime(1);
  expect(locks.workers).toBe(0);
});

it('gives every piece of work in the background its own time', async () => {
  await openIdleSession();
  runtimeEvents.next(backgroundWork('dev-server'));
  vi.advanceTimersByTime(4 * HOUR_MS);
  expect(locks.workers).toBe(0);

  runtimeEvents.next(backgroundWork('dev-server', 'tests'));
  vi.advanceTimersByTime(3 * HOUR_MS);
  expect(locks.workers).toBe(1);

  runtimeEvents.next(backgroundWork('dev-server'));
  vi.advanceTimersByTime(MINUTE_MS);
  expect(locks.workers).toBe(0);
});

it('tells whether any agent works', async () => {
  const states: boolean[] = [];
  sessions.isWorking.subscribe((isWorking) => states.push(isWorking));

  await openIdleSession();
  runtimeEvents.next(runStarted);
  runtimeEvents.next(runFinished);

  expect(states).toEqual([false, true, false, true, false]);
});

it('tells a run from waiting for the user and work in the background', async () => {
  let isRunning = false;
  sessions.isRunning.subscribe((value) => (isRunning = value));
  const opening = openSession();
  expect(isRunning).toBe(true);
  const session = await opening;
  expect(isRunning).toBe(true);
  vi.advanceTimersByTime(10 * SECOND_MS);
  expect(isRunning).toBe(false);

  const sending = session.send('hi');
  expect(isRunning).toBe(true);
  await sending;
  runtimeEvents.next(runStarted);
  runtimeEvents.next({ type: RuntimeSessionEventType.RunWaiting });
  expect(isRunning).toBe(false);
  runtimeEvents.next({ type: RuntimeSessionEventType.RunResumed });
  expect(isRunning).toBe(true);

  runtimeEvents.next(backgroundWork('server'));
  runtimeEvents.next(runFinished);
  expect(isRunning).toBe(false);
  expect(locks.workers).toBe(1);

  runtimeEvents.next(runStarted);
  runtimeEvents.error(new Error('crashed'));
  expect(isRunning).toBe(false);
});

it('starts no work while paused, but lets the current one end', async () => {
  const session = await openSession();
  runtimeEvents.next(runStarted);
  sessions.pause(true);

  expect(locks.workers).toBe(1);
  expect(sessions.canWork(kind)).toBe(false);
  await expect(openSession()).rejects.toThrow(RuntimeUpdatingException);
  runtimeEvents.next(runFinished);
  await expect(session.send('hi')).rejects.toThrow(RuntimeUpdatingException);

  sessions.pause(false);
  expect(sessions.canWork(kind)).toBe(true);
  await session.send('hi');
});

it('keeps working until a slow answer starts the run about the background', async () => {
  await openIdleSession();
  runtimeEvents.next(backgroundWork('tests'));

  runtimeEvents.next(backgroundWork());
  vi.advanceTimersByTime(MINUTE_MS - 1);
  expect(locks.lockForUpdate()).toBeNull();

  runtimeEvents.next(runStarted);
  vi.advanceTimersByTime(HOUR_MS);
  expect(locks.workers).toBe(1);
});

it('waits for the second run when two tasks end almost together', async () => {
  await openIdleSession();
  runtimeEvents.next(backgroundWork('tests'));
  runtimeEvents.next(backgroundWork());

  runtimeEvents.next(runStarted);
  runtimeEvents.next(runFinished);
  vi.advanceTimersByTime(MINUTE_MS - 1);
  expect(locks.lockForUpdate()).toBeNull();

  runtimeEvents.next(runStarted);
  runtimeEvents.next(runFinished);
  expect(locks.workers).toBe(0);
});

it('does not wait again after a minute without a run about the background', async () => {
  await openIdleSession();
  runtimeEvents.next(backgroundWork('tests'));
  runtimeEvents.next(backgroundWork());
  vi.advanceTimersByTime(MINUTE_MS);
  expect(locks.workers).toBe(0);

  runtimeEvents.next(runStarted);
  runtimeEvents.next(runFinished);
  expect(locks.workers).toBe(0);
});

it('waits for the run about the background that ended during another run', async () => {
  await openIdleSession();
  runtimeEvents.next(runStarted);
  runtimeEvents.next(backgroundWork('tests'));
  runtimeEvents.next(backgroundWork());
  vi.advanceTimersByTime(HOUR_MS);

  runtimeEvents.next(runFinished);
  vi.advanceTimersByTime(6 * SECOND_MS);
  expect(locks.lockForUpdate()).toBeNull();
});

it('waits for the run about the background no less because of a message', async () => {
  const session = await openSession();
  runtimeEvents.next(backgroundWork('tests'));
  runtimeEvents.next(backgroundWork());
  await session.send('hi');

  vi.advanceTimersByTime(MINUTE_MS - 1);
  expect(locks.workers).toBe(1);
  vi.advanceTimersByTime(1);
  expect(locks.workers).toBe(0);
});

it('warns once when the agent starts to work during an update', async () => {
  const warn = vi.spyOn(Logger.prototype, 'warn');
  await openIdleSession();
  locks.lockForUpdate();

  runtimeEvents.next(runStarted);
  runtimeEvents.next(backgroundWork('tests'));
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    'An update of codex may interrupt its agent: it is already running',
  );

  runtimeEvents.next(backgroundWork());
  runtimeEvents.next(runFinished);
  vi.advanceTimersByTime(MINUTE_MS);
  runtimeEvents.next(runStarted);
  expect(warn).toHaveBeenCalledTimes(2);
});

it('survives a lock that fails in the middle of the work', async () => {
  const session = await openIdleSession();
  const onEvent = vi.fn<(event: RuntimeSessionEvent) => void>();
  session.events.subscribe(onEvent);
  vi.spyOn(locks, 'lockForWork').mockImplementation(() => {
    throw new Error('read-only file');
  });

  runtimeEvents.next(runStarted);
  runtimeEvents.next(runFinished);

  expect(onEvent.mock.calls).toEqual([[runStarted], [runFinished]]);
  await expect(session.send('hi')).rejects.toThrow('read-only file');
  await expect(openSession()).rejects.toThrow('read-only file');
});

it('stops working when the message did not get through', async () => {
  const session = await openIdleSession();
  send.mockRejectedValue(new Error('no connection'));

  await expect(session.send('hi')).rejects.toThrow('no connection');
  expect(locks.workers).toBe(0);
});

it('stops working when the runtime crashes', async () => {
  const session = await openSession();
  const onError = vi.fn<(error: unknown) => void>();
  session.events.subscribe({ error: onError });
  runtimeEvents.next(runStarted);

  runtimeEvents.error(new Error('crashed'));

  expect(onError).toHaveBeenCalledOnce();
  expect(locks.workers).toBe(0);
});

it('does not hold the runtime when a session did not open', async () => {
  await expect(
    sessions.open(kind, () => Promise.reject(new Error('signed out'))),
  ).rejects.toThrow('signed out');
  expect(locks.workers).toBe(0);
});

it('does not open a session or start work during an update', async () => {
  const session = await openIdleSession();
  locks.lockForUpdate();

  await expect(openSession()).rejects.toThrow(RuntimeUpdatingException);
  await expect(session.send('hi')).rejects.toThrow(RuntimeUpdatingException);
  expect(send).not.toHaveBeenCalled();
});

it('closes the idle sessions of one runtime and tells at once', async () => {
  const codex = await openIdleSession();
  const onComplete = vi.fn<() => void>();
  codex.events.subscribe({ complete: onComplete });
  const closed = Promise.withResolvers<void>();
  close.mockReturnValue(closed.promise);

  await sessions.closeIdle(RuntimeKind.ClaudeCode);
  expect(close).not.toHaveBeenCalled();

  const closing = sessions.closeIdle(kind);
  expect(onComplete).toHaveBeenCalledOnce();
  closed.resolve();
  await closing;

  await sessions.closeIdle(kind);
  expect(close).toHaveBeenCalledOnce();
  await expect(codex.send('hi')).rejects.toThrow(RuntimeUpdatingException);
});
