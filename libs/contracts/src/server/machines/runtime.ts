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
  /** Starts by itself once the agents of this runtime finish their work. */
  Waiting: 'waiting',
  Updating: 'updating',
  Failed: 'failed',
} as const;
export type RuntimeUpdateStatus =
  (typeof RuntimeUpdateStatus)[keyof typeof RuntimeUpdateStatus];

/** Older versions take `codex update` for a prompt. */
export const CODEX_UPDATE_COMMAND_SINCE = '0.128.0';

/** The daemon gives up in 15 minutes and may need a few more to check. */
export const RUNTIME_UPDATE_LIMIT_MS = 20 * 60_000;
