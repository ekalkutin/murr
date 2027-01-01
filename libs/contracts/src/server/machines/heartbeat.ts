/** Each side drops the connection when the other is silent for too long. */
export const MachineHeartbeat = {
  pingIntervalMs: 30_000,
  silenceLimitMs: 45_000,
} as const;
