export const IdentityApi = {
  SignUp: '/auth/sign-up',
  SignIn: '/auth/sign-in',
  SignOut: '/auth/sign-out',
  SignOutEverywhere: '/auth/sign-out-everywhere',
  Me: '/auth/me',
  /** Devices this one has not answered about yet. */
  NewDevices: '/auth/new-devices',
  /** "It was me". Other devices go on asking. */
  ConfirmNewDevice: '/auth/new-devices/:sessionId/confirm',
  /** "It was not me". Signs everyone out, the one who asked as well. */
  DisownNewDevice: '/auth/new-devices/:sessionId/disown',
} as const;
