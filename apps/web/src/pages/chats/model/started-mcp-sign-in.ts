import type { AccountStorage } from '../../../shared/session';

const NAME = 'mcp-sign-in';

/** Nothing secret: the code and the keys are never stored. */
export type StartedMcpSignIn = {
  /** Comes back with the answer, so another sign-in is not taken for this one. */
  state: string;
  agentId: string;
  serverId: string;
};

const stateOf = (query: string): string | null =>
  new URLSearchParams(query).get('state');

export const saveStartedMcpSignIn = (
  storage: AccountStorage,
  signInUrl: string,
  target: Omit<StartedMcpSignIn, 'state'>,
): void => {
  const state = stateOf(new URL(signInUrl).search);
  storage.set(NAME, state && JSON.stringify({ state, ...target }));
};

/** `null` if this browser has not started the sign-in with this answer. */
export const startedMcpSignIn = (
  storage: AccountStorage,
  query: string,
): StartedMcpSignIn | null => {
  const saved = storage.get(NAME);
  if (!saved) return null;
  const started = JSON.parse(saved) as StartedMcpSignIn;
  return started.state === stateOf(query) ? started : null;
};

export const dropStartedMcpSignIn = (storage: AccountStorage): void =>
  storage.set(NAME, null);
