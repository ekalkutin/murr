import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

import {
  MACHINE_PROTOCOL_VERSION,
  MachineHeartbeat,
  RuntimeKind,
  RuntimeStatus,
  RuntimeUpdateStatus,
} from '@murr/contracts/server/machines';

import type { MachineAgentsChannel } from '../../application/machine-agents-channel.js';
import type { MachineLinksChannel } from '../../application/machine-links-channel.js';
import {
  ConnectResult,
  type ConnectMachineUseCase,
  type DisconnectMachineUseCase,
  type MarkMachineSeenUseCase,
  type ReportMachineRuntimesUseCase,
  type ReportMachineUpdateUseCase,
  type UnpairCurrentMachineUseCase,
} from '../../application/use-cases/index.js';

import { MachinesGateway } from './machines.gateway.js';

const markSeen = vi.fn<MarkMachineSeenUseCase['execute']>();
const saveRuntimes = vi.fn<ReportMachineRuntimesUseCase['execute']>();

const connect = () => {
  const gateway = new MachinesGateway(
    {
      execute: async () => ConnectResult.Connected,
    } as unknown as ConnectMachineUseCase,
    { execute: markSeen } as unknown as MarkMachineSeenUseCase,
    { execute: async () => {} } as unknown as ReportMachineUpdateUseCase,
    { execute: saveRuntimes } as unknown as ReportMachineRuntimesUseCase,
    { execute: async () => {} } as unknown as UnpairCurrentMachineUseCase,
    { execute: () => {} } as unknown as DisconnectMachineUseCase,
    { connected: { next: () => {} } } as unknown as MachineAgentsChannel,
    { connected: { next: () => {} } } as unknown as MachineLinksChannel,
  );
  const terminate = vi.fn<() => void>();
  const socket = {
    once: () => {},
    readyState: WebSocket.OPEN,
    send: () => {},
    terminate,
  } as unknown as WebSocket;
  gateway.handleConnection(socket);

  const authenticate = () =>
    gateway.authenticate(socket, {
      protocolVersion: MACHINE_PROTOCOL_VERSION,
      machineId: crypto.randomUUID(),
      signature: '',
      version: '1.0.0',
      updateStatus: null,
    });
  const sendPings = (count: number) => {
    for (let ping = 0; ping < count; ping++) {
      vi.advanceTimersByTime(MachineHeartbeat.pingIntervalMs);
      gateway.ping(socket);
    }
  };
  const reportCodex = (updateStatus: RuntimeUpdateStatus | null) =>
    gateway.reportRuntimes(socket, {
      runtimes: [
        {
          kind: RuntimeKind.Codex,
          status: RuntimeStatus.Ready,
          version: '1.0.0',
          availableVersion: null,
          updateStatus,
        },
      ],
    });

  return { authenticate, reportCodex, sendPings, terminate };
};

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.useFakeTimers();
  markSeen.mockReset().mockResolvedValue();
  saveRuntimes.mockReset().mockResolvedValue();
});

afterEach(() => vi.useRealTimers());

it('drops a machine that stays silent', async () => {
  const { authenticate, terminate } = connect();
  await authenticate();

  vi.advanceTimersByTime(MachineHeartbeat.silenceLimitMs);

  expect(terminate).toHaveBeenCalledOnce();
});

it('keeps a machine that pings and remembers when it was seen', async () => {
  const { authenticate, sendPings, terminate } = connect();
  await authenticate();

  sendPings(5);

  expect(terminate).not.toHaveBeenCalled();
  expect(markSeen).toHaveBeenCalledTimes(5);
});

it('does not keep a connection that only pings', () => {
  const { sendPings, terminate } = connect();

  sendPings(2);

  expect(terminate).toHaveBeenCalledOnce();
  expect(markSeen).not.toHaveBeenCalled();
});

it('keeps a machine online when the time is not saved', async () => {
  markSeen.mockRejectedValue(new Error('database is down'));
  const { authenticate, sendPings, terminate } = connect();
  await authenticate();

  sendPings(2);

  expect(terminate).not.toHaveBeenCalled();
});

it('saves the reports of a machine in the order they came', async () => {
  const { authenticate, reportCodex } = connect();
  await authenticate();
  const firstSave = Promise.withResolvers<void>();
  saveRuntimes.mockReturnValueOnce(firstSave.promise);

  const first = reportCodex(RuntimeUpdateStatus.Updating);
  const second = reportCodex(null);
  await vi.advanceTimersByTimeAsync(0);
  expect(saveRuntimes).toHaveBeenCalledOnce();

  firstSave.resolve();
  await Promise.all([first, second]);
  expect(
    saveRuntimes.mock.calls.map(([, , [runtime]]) => runtime?.updateStatus),
  ).toEqual([RuntimeUpdateStatus.Updating, null]);
});

it('saves the next report after a failed one', async () => {
  const { authenticate, reportCodex } = connect();
  await authenticate();
  saveRuntimes.mockRejectedValueOnce(new Error('database is down'));

  const first = reportCodex(RuntimeUpdateStatus.Updating);
  const second = reportCodex(null);

  await expect(first).rejects.toThrow('database is down');
  await second;
  expect(saveRuntimes).toHaveBeenCalledTimes(2);
});
