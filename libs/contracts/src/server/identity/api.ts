export const IdentityApi = {
  SignUp: '/auth/sign-up',
  SignIn: '/auth/sign-in',
  SignOut: '/auth/sign-out',
  SignOutEverywhere: '/auth/sign-out-everywhere',
  Me: '/auth/me',
  /** Devices that signed in with the password after this one. */
  NewDevices: '/auth/new-devices',
  /** "It was me". Other devices go on asking. */
  ConfirmNewDevice: '/auth/new-devices/:sessionId/confirm',
  /** "It was not me". Signs everyone out and the one who asked in again. */
  DisownNewDevice: '/auth/new-devices/:sessionId/disown',
} as const;
