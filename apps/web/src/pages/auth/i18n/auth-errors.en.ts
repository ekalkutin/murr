import type {
  IdentityErrorCode,
  IdentityValidation,
} from '@murr/contracts/server/identity';

type KeyWithin<Key extends string> = Key extends `${string}.${infer Name}`
  ? Name
  : never;

export default {
  identity: {
    emailRequired: 'Enter your email address.',
    emailTooLong: 'Use no more than {{identity.emailMaxLength}} characters.',
    emailInvalid: 'Enter a valid email address.',
    passwordRequired: 'Enter your password.',
    passwordTooShort: 'Use at least {{identity.passwordMinLength}} characters.',
    passwordTooLong:
      'Use no more than {{identity.passwordMaxLength}} characters.',
  } satisfies Record<KeyWithin<IdentityValidation>, string>,
  api: {
    UNAUTHENTICATED: 'Sign in to continue.',
    INVALID_CREDENTIALS: 'Incorrect email or password.',
    EMAIL_ALREADY_TAKEN: 'This email already has an account.',
    unavailable: 'Couldn’t reach Murr. Please try again.',
    unexpected: 'Something went wrong. Please try again.',
  } satisfies Record<IdentityErrorCode | 'unavailable' | 'unexpected', string>,
};
