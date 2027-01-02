export const MachinesErrorCode = {
  /** The code is unknown, expired or already used. */
  PairingCodeInvalid: 'PAIRING_CODE_INVALID',
  MachineKeyInvalid: 'MACHINE_KEY_INVALID',
  MachineNotFound: 'MACHINE_NOT_FOUND',
  MachineOffline: 'MACHINE_OFFLINE',
} as const;
export type MachinesErrorCode =
  (typeof MachinesErrorCode)[keyof typeof MachinesErrorCode];
