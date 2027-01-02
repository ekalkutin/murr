const KB = 1024;
const MB = 1024 * KB;

export const LinkLimits = {
  /** One packet of the channel. Small ones let a ping pass between them. */
  packetBytes: 16 * KB,
  /** The longest message takes 600 KB if JSON escapes every character. */
  commandBytes: MB,
  eventBytes: 64 * MB,
  /** What a side accepts before the other one has proved who it is. */
  unverifiedBytes: 4 * KB,
  /** A client that does not read would take all the memory of the machine. */
  unsentBytes: 64 * MB,
  sdpLength: 16_000,
  candidates: 20,
  linksPerDevice: 8,
  linksPerMachine: 32,
  offersPerMinute: 60,
  commandsPerSecond: 50,
  /** Commands sent again after a break come all at once. */
  commandsAtOnce: 500,
  verificationMs: 10_000,
} as const;

/** Each side closes the channel when the other is silent for too long. */
export const LinkHeartbeat = {
  pingIntervalMs: 4_000,
  silenceLimitMs: 12_000,
} as const;
