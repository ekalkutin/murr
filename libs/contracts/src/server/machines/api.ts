export const MachinesApi = {
  List: '/machines',
  Unpair: '/machines/:machineId',
  CreatePairingCode: '/machines/pairing-codes',
  Pair: '/machines/pair',
  /** Brings back a machine that the server has forgotten, with the same id. */
  Restore: '/machines/restore',
  /** Answers once the machine has the command, the list shows the progress. */
  UpdateRuntime: '/machines/runtimes/:runtimeId/update',
  /** Only while the update waits for the agents, later it changes nothing. */
  CancelRuntimeUpdate: '/machines/runtimes/:runtimeId/update',
  /** WebSocket, which the daemon keeps open while it runs. */
  Connect: '/machines/connect',
} as const;
