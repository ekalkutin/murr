export const IdentityLimits = {
  emailMaxLength: 254,
  passwordMinLength: 8,
  passwordMaxLength: 128,
} as const;

export const IdentityValidation = {
  EmailRequired: 'identity.emailRequired',
  EmailTooLong: 'identity.emailTooLong',
  EmailInvalid: 'identity.emailInvalid',
  PasswordRequired: 'identity.passwordRequired',
  PasswordTooShort: 'identity.passwordTooShort',
  PasswordTooLong: 'identity.passwordTooLong',
} as const;
export type IdentityValidation =
  (typeof IdentityValidation)[keyof typeof IdentityValidation];
