export const LinksApi = {
  /** Safe to repeat. Every machine of the account knows the device afterwards. */
  AuthorizeDevice: '/devices',
  /** Ends its session as well. Also for a device that is already gone. */
  RevokeDevice: '/devices/:deviceId',
  /** Passes the offer to the machine and returns its answer. */
  Open: '/machines/:machineId/links',
} as const;

/** The server waits this long for the machine to answer an offer. */
export const LINK_ANSWER_TIMEOUT_MS = 10_000;
