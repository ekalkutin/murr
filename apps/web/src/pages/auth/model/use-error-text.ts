import {
  IdentityLimits,
  type IdentityValidation,
} from '@murr/contracts/server/identity';

import { useMessages } from '../../../shared/i18n';
import type { apiErrorKey } from '../api/api-error-key';

type ErrorKey = IdentityValidation | ReturnType<typeof apiErrorKey>;

const limits = { identity: IdentityLimits };

/** Forms keep error keys, so a language change also updates visible errors. */
export const useErrorText = () => {
  const t = useMessages('authErrors');

  return (key: string | undefined) => key && t(key as ErrorKey, limits);
};
