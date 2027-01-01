import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { pairingCodeSchema } from '@murr/contracts/server/machines';

import { AccountId, WorkspaceId } from '../../../../shared/kernel/index.js';

import { PairingCode } from './pairing-code.js';

const createCode = () =>
  PairingCode.create({
    workspaceId: new WorkspaceId(),
    ownerId: new AccountId(),
  });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => vi.useRealTimers());

it('generates a code the daemon accepts', () => {
  const { value } = createCode();

  expect(pairingCodeSchema.parse(value)).toBe(value);
});

it('expires in ten minutes', () => {
  const code = createCode();
  vi.advanceTimersByTime(10 * 60 * 1000 - 1);
  expect(code.isExpired).toBe(false);

  vi.advanceTimersByTime(1);
  expect(code.isExpired).toBe(true);
});
