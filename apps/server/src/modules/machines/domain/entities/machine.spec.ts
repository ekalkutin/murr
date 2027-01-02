import { generateKeyPairSync } from 'node:crypto';

import { expect, it } from 'vitest';

import {
  MACHINE_UPDATE_LIMIT_MS,
  MachineUpdateStatus,
} from '@murr/contracts/server/machines';

import { Machine } from './machine.js';

const publicKey = generateKeyPairSync('ed25519')
  .publicKey.export({ type: 'spki', format: 'der' })
  .toString('base64');

const machineThatReported = (updateStatus: string, agoMs: number) =>
  Machine.reconstitute({
    id: crypto.randomUUID(),
    ownerId: crypto.randomUUID(),
    name: 'home-pc',
    publicKey,
    lastSeenAt: null,
    version: '1.0.0',
    updateStatus,
    updateReportedAt: new Date(Date.now() - agoMs),
  });

it('forgets an update that was interrupted', () => {
  const { Updating } = MachineUpdateStatus;

  expect(machineThatReported(Updating, 1000).updateStatus).toBe(Updating);
  expect(
    machineThatReported(Updating, MACHINE_UPDATE_LIMIT_MS + 1000).updateStatus,
  ).toBeNull();
});

it('remembers a failed update', () => {
  const { Failed } = MachineUpdateStatus;

  expect(
    machineThatReported(Failed, MACHINE_UPDATE_LIMIT_MS + 1000).updateStatus,
  ).toBe(Failed);
});
