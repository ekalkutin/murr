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
    sessionEnded: 'Another device ended this session. Sign in again.',
    invalidCredentials: 'Incorrect email or password.',
    emailAlreadyTaken: 'This email already has an account.',
    tooManyAttempts: 'Too many attempts. Wait {{minutes}} min.',
    newDeviceNotFound: 'This notice is out of date. Reload the page.',
  },
  machines: {
    machineNotFound: 'This machine is already unpaired.',
    machineOffline: 'This machine is offline.',
  },
  agents: {
    agentNotFound: 'This agent is already deleted.',
    nameRequired: 'Enter a name.',
    nameTooLong: 'Use no more than {{agents.nameMaxLength}} characters.',
    nameInvalid: 'Use letters and numbers, with “-” or “_” between them.',
    nameTaken: 'You already have an agent with this name.',
    descriptionRequired: 'Describe who this agent is and what it is for.',
    descriptionTooLong:
      'Use no more than {{agents.descriptionMaxLength}} characters.',
    instructionsTooLong:
      'Use no more than {{agents.instructionsMaxLength}} characters.',
    folderInvalid: 'Enter the full path to the folder.',
    tooManyFolders: 'Add no more than {{agents.foldersMaxCount}} folders.',
    runtimeRequired: 'Choose a runtime.',
    runtimeNotFound: 'This runtime is no longer available. Choose another one.',
    avatarImageNotFound: 'This image was already replaced. Choose another one.',
    avatarImageInvalid: 'Couldn’t read this image. Choose another one.',
  },
} satisfies Texts;
