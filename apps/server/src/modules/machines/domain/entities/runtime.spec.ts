import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  RUNTIME_UPDATE_LIMIT_MS,
  RuntimeKind,
  RuntimeStatus,
  RuntimeUpdateStatus,
} from '@murr/contracts/server/machines';

import { MachineId } from '../value-objects/index.js';

import { Runtime } from './runtime.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const createRuntime = (updateStatus: RuntimeUpdateStatus) =>
  Runtime.create({
    machineId: new MachineId(),
    kind: RuntimeKind.Codex,
    status: RuntimeStatus.Ready,
    version: '1.0.0',
    availableVersion: null,
    updateStatus,
  });

it('forgets an update that nobody finished', () => {
  const runtime = createRuntime(RuntimeUpdateStatus.Updating);

  vi.advanceTimersByTime(RUNTIME_UPDATE_LIMIT_MS);
  expect(runtime.updateStatus).toBe(RuntimeUpdateStatus.Updating);

  vi.advanceTimersByTime(1);
  expect(runtime.updateStatus).toBeNull();
});

it('remembers a failed update', () => {
  const runtime = createRuntime(RuntimeUpdateStatus.Failed);

  vi.advanceTimersByTime(RUNTIME_UPDATE_LIMIT_MS + 1);

  expect(runtime.updateStatus).toBe(RuntimeUpdateStatus.Failed);
});

it('waits for the agent as long as it takes', () => {
  const runtime = createRuntime(RuntimeUpdateStatus.Waiting);

  vi.advanceTimersByTime(100 * RUNTIME_UPDATE_LIMIT_MS);

  expect(runtime.updateStatus).toBe(RuntimeUpdateStatus.Waiting);
});
