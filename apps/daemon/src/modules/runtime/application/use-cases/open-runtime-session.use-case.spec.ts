import { beforeEach, expect, it, vi } from 'vitest';

import { RuntimeKind, RuntimeStatus } from '@murr/contracts/server/machines';

import type {
  RuntimeDetector,
  RuntimeLauncher,
  RuntimeSession,
} from '../ports/index.js';

import { OpenRuntimeSessionUseCase } from './open-runtime-session.use-case.js';

const kind = RuntimeKind.Codex;
const options = { folder: '/project' };
const session = {} as RuntimeSession;

const detect = vi.fn<RuntimeDetector['detect']>();
const open = vi.fn<RuntimeLauncher['open']>();
const openRuntimeSession = new OpenRuntimeSessionUseCase(
  [{ kind, detect }],
  [{ kind, open }],
);

const detectStatus = (status: RuntimeStatus) =>
  detect.mockResolvedValue({
    kind,
    status,
    version: null,
    availableVersion: null,
  });

beforeEach(() => {
  vi.resetAllMocks();
  open.mockResolvedValue(session);
});

it('opens a session of a runtime that is ready', async () => {
  detectStatus(RuntimeStatus.Ready);

  expect(await openRuntimeSession.execute(kind, options)).toBe(session);
  expect(open).toHaveBeenCalledExactlyOnceWith(options);
});

it.each([
  [RuntimeStatus.NotInstalled, 'is not installed'],
  [RuntimeStatus.Outdated, 'is too old'],
  [RuntimeStatus.SignedOut, 'is not signed in with a subscription'],
])('does not open a runtime that is %s', async (status, reason) => {
  detectStatus(status);

  await expect(openRuntimeSession.execute(kind, options)).rejects.toThrow(
    reason,
  );
  expect(open).not.toHaveBeenCalled();
});

it('does not open a runtime that it could not check', async () => {
  detect.mockRejectedValue(new Error('timed out'));

  await expect(openRuntimeSession.execute(kind, options)).rejects.toThrow(
    'could not be checked: timed out',
  );
  expect(open).not.toHaveBeenCalled();
});
