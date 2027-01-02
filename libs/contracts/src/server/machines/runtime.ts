export const RuntimeKind = {
  ClaudeCode: 'claude-code',
  Codex: 'codex',
} as const;
export type RuntimeKind = (typeof RuntimeKind)[keyof typeof RuntimeKind];

export const RuntimeStatus = {
  Ready: 'ready',
  NotInstalled: 'not-installed',
  /** Older than Murr can work with. */
  Outdated: 'outdated',
  SignedOut: 'signed-out',
  /** The check itself failed, the log of the daemon has the reason. */
  Failed: 'failed',
} as const;
export type RuntimeStatus = (typeof RuntimeStatus)[keyof typeof RuntimeStatus];

/** What the daemon is doing about a newer version of the runtime. */
export const RuntimeUpdateStatus = {
  Updating: 'updating',
  Failed: 'failed',
} as const;
export type RuntimeUpdateStatus =
  (typeof RuntimeUpdateStatus)[keyof typeof RuntimeUpdateStatus];
