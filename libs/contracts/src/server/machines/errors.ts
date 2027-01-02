export const MachinesErrorCode = {
  /** The code is unknown, expired or already used. */
  PairingCodeInvalid: 'PAIRING_CODE_INVALID',
  MachineKeyInvalid: 'MACHINE_KEY_INVALID',
  MachineNotFound: 'MACHINE_NOT_FOUND',
  MachineOffline: 'MACHINE_OFFLINE',
  /** There is nothing to restore: the server knows this machine and its key. */
  MachineAlreadyPaired: 'MACHINE_ALREADY_PAIRED',
  /** It was paired with another account, or the machine does not know with which. */
  MachineOfAnotherAccount: 'MACHINE_OF_ANOTHER_ACCOUNT',
  /** The user has unpaired it, or its id or key belongs to another machine. */
  MachineNotRestorable: 'MACHINE_NOT_RESTORABLE',
} as const;
export type MachinesErrorCode =
  (typeof MachinesErrorCode)[keyof typeof MachinesErrorCode];
