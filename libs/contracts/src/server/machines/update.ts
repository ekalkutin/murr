/** What the daemon is doing about a newer version of Murr. */
export const MachineUpdateStatus = {
  Updating: 'updating',
  Failed: 'failed',
} as const;
export type MachineUpdateStatus =
  (typeof MachineUpdateStatus)[keyof typeof MachineUpdateStatus];

/** An update that takes longer has been interrupted. */
export const MACHINE_UPDATE_LIMIT_MS = 15 * 60_000;
