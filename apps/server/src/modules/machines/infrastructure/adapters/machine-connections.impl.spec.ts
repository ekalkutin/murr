import { expect, it, vi } from 'vitest';

import {
  DisconnectReason,
  type MachineConnection,
} from '../../application/ports/index.js';
import { MachineId } from '../../domain/value-objects/index.js';

import { MachineConnectionsImpl } from './machine-connections.impl.js';

const createConnection = () => ({
  isOpen: () => true,
  updateRuntime: () => {},
  sendAgents: () => {},
  settleAgents: () => {},
  sendDevices: () => {},
  openLink: () => {},
  cancelRuntimeUpdate: () => {},
  close: vi.fn<MachineConnection['close']>(),
});

it('replaces a connection the machine has lost', () => {
  const connections = new MachineConnectionsImpl();
  const id = new MachineId();
  const lost = createConnection();
  const current = createConnection();

  connections.add(id, lost);
  connections.add(id, current);
  connections.remove(id, lost);

  expect(lost.close).toHaveBeenCalledExactlyOnceWith(
    DisconnectReason.ConnectedElsewhere,
  );
  expect(connections.has(id)).toBe(true);

  connections.remove(id, current);
  expect(connections.has(id)).toBe(false);
});

it('tells an unpaired machine why it is disconnected', () => {
  const connections = new MachineConnectionsImpl();
  const id = new MachineId();
  const connection = createConnection();
  connections.add(id, connection);

  connections.close(id, DisconnectReason.Unpaired);

  expect(connection.close).toHaveBeenCalledWith(DisconnectReason.Unpaired);
  expect(connections.has(id)).toBe(false);
});
