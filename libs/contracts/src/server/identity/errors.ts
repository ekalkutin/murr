export const IdentityErrorCode = {
  Unauthenticated: 'UNAUTHENTICATED',
  /** Somebody ended the session from another device. */
  SessionEnded: 'SESSION_ENDED',
  InvalidCredentials: 'INVALID_CREDENTIALS',
  EmailAlreadyTaken: 'EMAIL_ALREADY_TAKEN',
  /** `minutes` in `params` tells how long to wait. */
  TooManyAttempts: 'TOO_MANY_ATTEMPTS',
  /** Another device has already answered or the session is older than this one. */
  NewDeviceNotFound: 'NEW_DEVICE_NOT_FOUND',
} as const;
export type IdentityErrorCode =
  (typeof IdentityErrorCode)[keyof typeof IdentityErrorCode];
