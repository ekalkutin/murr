export const MachinesApi = {
  List: '/machines',
  Unpair: '/machines/:machineId',
  CreatePairingCode: '/machines/pairing-codes',
  Pair: '/machines/pair',
  /** WebSocket, which the daemon keeps open while it runs. */
  Connect: '/machines/connect',
} as const;
