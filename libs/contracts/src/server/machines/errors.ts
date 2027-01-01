export const MachinesErrorCode = {
  /** The code is unknown, expired or already used. */
  PairingCodeInvalid: 'PAIRING_CODE_INVALID',
} as const;
export type MachinesErrorCode =
  (typeof MachinesErrorCode)[keyof typeof MachinesErrorCode];
