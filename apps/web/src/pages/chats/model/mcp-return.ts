import { Routes } from '../../../shared/config';

/** Has a one-time code, so it lives only here and only until it is used. */
let query: string | null = null;

/**
 * Takes the answer of a sign-in page out of the address bar. Has to run before
 * anything that could send the address somewhere.
 */
export const captureMcpReturn = (): void => {
  const { pathname, search } = window.location;
  if (pathname !== Routes.McpCallback || !search) return;
  query = search.slice(1);
  window.history.replaceState(null, '', pathname);
};

export const getMcpReturn = (): string | null => query;

export const forgetMcpReturn = (): void => {
  query = null;
};
