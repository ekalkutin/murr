import { AgentsLimits } from '@murr/contracts/server/agents';
import type { ApiErrorDto } from '@murr/contracts/server/errors';
import { IdentityLimits } from '@murr/contracts/server/identity';

import { useMessages } from '../i18n';

import type { ErrorKey } from './error-key';

const limits = { identity: IdentityLimits, agents: AgentsLimits };
const unknownKey: ErrorKey = 'common.invalidValue';

export type FormError = {
  message?: string;
  params?: ApiErrorDto['params'];
};

/** Forms keep error keys, so a language change also updates visible errors. */
export const useErrorText = () => {
  const t = useMessages('errors');

  // Zod puts its own English text here when a schema has no key for a rule.
  return ({ message: key, params }: FormError) =>
    key && t([key as ErrorKey, unknownKey], { ...params, ...limits });
};
