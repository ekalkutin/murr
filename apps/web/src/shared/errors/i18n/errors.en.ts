import type { ErrorKey } from '../error-key';

type GroupOf<Key> = Key extends `${infer Group}.${string}` ? Group : never;
type NameIn<Group extends string, Key> = Key extends `${Group}.${infer Name}`
  ? Name
  : never;
type Texts = {
  [Group in GroupOf<ErrorKey>]: Record<NameIn<Group, ErrorKey>, string>;
};

export default {
  common: {
    connection: 'Couldn’t reach Murr. Please try again.',
    unexpected: 'Something went wrong. Please try again.',
    invalidValue: 'Check this value.',
  },
  identity: {
    emailRequired: 'Enter your email address.',
    emailTooLong: 'Use no more than {{identity.emailMaxLength}} characters.',
    emailInvalid: 'Enter a valid email address.',
    passwordRequired: 'Enter your password.',
    passwordTooShort: 'Use at least {{identity.passwordMinLength}} characters.',
    passwordTooLong:
      'Use no more than {{identity.passwordMaxLength}} characters.',
    unauthenticated: 'Sign in to continue.',
    invalidCredentials: 'Incorrect email or password.',
    emailAlreadyTaken: 'This email already has an account.',
  },
  machines: {
    pairingCodeInvalid: 'The code is wrong, expired or already used.',
    machineKeyInvalid: 'The machine sent an invalid key.',
    machineNotFound: 'This machine is already unpaired.',
  },
} satisfies Texts;
