import { IdentityLimits } from '@murr/contracts/server/identity';

import { useMessages } from '../i18n';

import type { ErrorKey } from './error-key';

const limits = { identity: IdentityLimits };
const unknownKey: ErrorKey = 'common.invalidValue';

/** Forms keep error keys, so a language change also updates visible errors. */
export const useErrorText = () => {
  const t = useMessages('errors');

  // Zod puts its own English text here when a schema has no key for a rule.
  return (key: string | undefined) =>
    key && t([key as ErrorKey, unknownKey], limits);
};
