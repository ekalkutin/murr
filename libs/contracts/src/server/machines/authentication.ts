/**
 * The text a machine signs to prove its identity. The prefix keeps the
 * signature from being valid anywhere else the same key is used.
 */
export const machineAuthenticationText = (machineId: string, nonce: string) =>
  `murr:machine-authentication:${machineId}:${nonce}`;
