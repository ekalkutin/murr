const SAFE_URL = /^(?:https?:\/\/|mailto:)/i;

/** An address in a reply may lead out of Murr, but not into it. */
export const isSafeUrl = (url: string | undefined): url is string =>
  !!url && SAFE_URL.test(url);
