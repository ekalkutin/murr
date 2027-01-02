import { Logger } from '@nestjs/common';
import type { Subscription } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  RuntimeKind,
  RuntimeStatus,
  type ReportedRuntimeDto,
} from '@murr/contracts/server/machines';

import { RuntimeStates } from '../../domain/entities/index.js';
import type { RuntimeDetector } from '../ports/index.js';

import { WatchRuntimesUseCase } from './watch-runtimes.use-case.js';

const MINUTE_MS = 60_000;

const codex = (status: RuntimeStatus): ReportedRuntimeDto => ({
  kind: RuntimeKind.Codex,
  status,
  version: null,
  availableVersion: null,
  updateStatus: null,
});
const claudeCode: ReportedRuntimeDto = {
  kind: RuntimeKind.ClaudeCode,
  status: RuntimeStatus.Ready,
  version: '2.1.358',
  availableVersion: null,
  updateStatus: null,
};

const detectCodex = vi.fn<RuntimeDetector['detect']>();
const warn = vi.fn<(message: unknown) => void>();
const onChange = vi.fn<(runtimes: ReportedRuntimeDto[]) => void>();
let watching: Subscription;

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  Logger.overrideLogger({ log: () => {}, error: () => {}, warn });
  const watchRuntimes = new WatchRuntimesUseCase(
    [
      { kind: RuntimeKind.ClaudeCode, detect: async () => claudeCode },
      { kind: RuntimeKind.Codex, detect: detectCodex },
    ],
    new RuntimeStates(),
  );
  watching = watchRuntimes.start();
  watchRuntimes.runtimes.subscribe(onChange);
});

afterEach(() => {
  watching.unsubscribe();
  vi.useRealTimers();
});

it('reports the runtimes again only after a change', async () => {
  detectCodex.mockResolvedValue(codex(RuntimeStatus.SignedOut));
  await vi.advanceTimersByTimeAsync(2 * MINUTE_MS);

  expect(detectCodex).toHaveBeenCalledTimes(3);
  expect(onChange).toHaveBeenCalledExactlyOnceWith([
    claudeCode,
    codex(RuntimeStatus.SignedOut),
  ]);

  detectCodex.mockResolvedValue(codex(RuntimeStatus.Ready));
  await vi.advanceTimersByTimeAsync(MINUTE_MS);

  expect(onChange).toHaveBeenLastCalledWith([
    claudeCode,
    codex(RuntimeStatus.Ready),
  ]);
});

it('reports the others when one check fails and logs the reason once', async () => {
  detectCodex.mockRejectedValue(new Error('timed out'));
  await vi.advanceTimersByTimeAsync(2 * MINUTE_MS);

  expect(onChange).toHaveBeenCalledExactlyOnceWith([
    claudeCode,
    codex(RuntimeStatus.Failed),
  ]);
  expect(warn).toHaveBeenCalledOnce();
});
