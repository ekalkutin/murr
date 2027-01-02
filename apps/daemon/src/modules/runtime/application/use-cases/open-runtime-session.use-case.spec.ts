import { NEVER } from 'rxjs';
import { beforeEach, expect, it, vi } from 'vitest';

import { PermissionMode } from '@murr/contracts/server/agents';
import { RuntimeKind, RuntimeStatus } from '@murr/contracts/server/machines';

import type {
  RuntimeDetector,
  RuntimeLauncher,
  RuntimeLocks,
  RuntimeSession,
} from '../ports/index.js';
import { RuntimeSessions } from '../sessions/index.js';

import { OpenRuntimeSessionUseCase } from './open-runtime-session.use-case.js';

const kind = RuntimeKind.Codex;
const options = {
  folder: '/project',
  permissionMode: PermissionMode.Ask,
};
const session = { id: 'session', events: NEVER } as unknown as RuntimeSession;

const detect = vi.fn<RuntimeDetector['detect']>();
const open = vi.fn<RuntimeLauncher['open']>();
const lockForWork = vi.fn<RuntimeLocks['lockForWork']>();
const openRuntimeSession = new OpenRuntimeSessionUseCase(
  [{ kind, detect }],
  [{ kind, open }],
  new RuntimeSessions({ lockForWork, lockForUpdate: () => null }),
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
  lockForWork.mockReturnValue({ release: () => {} });
});

it('opens a session of a runtime that is ready', async () => {
  detectStatus(RuntimeStatus.Ready);

  const opened = await openRuntimeSession.execute(kind, options);

  expect(opened.id).toBe(session.id);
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

it('does not even check a runtime that is being updated', async () => {
  lockForWork.mockReturnValue(null);

  await expect(openRuntimeSession.execute(kind, options)).rejects.toThrow(
    'is being updated',
  );
  expect(detect).not.toHaveBeenCalled();
});
