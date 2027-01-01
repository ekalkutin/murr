import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

import { MachineHeartbeat } from '@murr/contracts/server/machines';

import type { MachineConnections } from '../../application/ports/index.js';
import type {
  AuthenticateMachineUseCase,
  MarkMachineSeenUseCase,
  UnpairCurrentMachineUseCase,
} from '../../application/use-cases/index.js';

import { MachinesGateway } from './machines.gateway.js';

const markSeen = vi.fn<MarkMachineSeenUseCase['execute']>();

const connect = () => {
  const gateway = new MachinesGateway(
    { execute: async () => true } as unknown as AuthenticateMachineUseCase,
    { execute: markSeen } as unknown as MarkMachineSeenUseCase,
    { execute: async () => {} } as unknown as UnpairCurrentMachineUseCase,
    { add: () => {} } as unknown as MachineConnections,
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
      machineId: crypto.randomUUID(),
      signature: '',
    });
  const sendPings = (count: number) => {
    for (let ping = 0; ping < count; ping++) {
      vi.advanceTimersByTime(MachineHeartbeat.pingIntervalMs);
      gateway.ping(socket);
    }
  };

  return { authenticate, sendPings, terminate };
};

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.useFakeTimers();
  markSeen.mockReset().mockResolvedValue();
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
  expect(markSeen).toHaveBeenCalledTimes(6);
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
