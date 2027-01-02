/**
 * The text a machine signs to prove its identity. The prefix keeps the
 * signature from being valid anywhere else the same key is used.
 */
export const machineAuthenticationText = (machineId: string, nonce: string) =>
  `murr:machine-authentication:${machineId}:${nonce}`;

/** The pairing code works once, so the signature cannot be used again. */
export const machineRestorationText = (machineId: string, code: string) =>
  `murr:machine-restoration:${machineId}:${code}`;
