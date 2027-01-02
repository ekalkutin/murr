/**
 * The text a machine signs to prove its identity. The prefix keeps the
 * signature from being valid anywhere else the same key is used.
 */
export const machineAuthenticationText = (machineId: string, nonce: string) =>
  `murr:machine-authentication:${machineId}:${nonce}`;

/**
 * The pairing code works once, so the signature cannot be used again.
 *
 * The id of the account is random and made by one server, so another server
 * cannot pass the signature on and get the machine for an account of its own.
 * The address is not signed: a server may move and does not know its address
 * for sure.
 */
export const machineRestorationText = (
  machineId: string,
  code: string,
  accountId: string | null,
) =>
  `murr:machine-restoration:${machineId}:${code}:${accountId ?? 'unknown-account'}`;
