import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { apiErrorCode, isConnectionError } from '../../../shared/api';

const knownCodes = Object.values(IdentityErrorCode);

export const apiErrorKey = (error: unknown) => {
  if (isConnectionError(error)) return 'api.unavailable';

  const code = knownCodes.find((known) => known === apiErrorCode(error));
  return `api.${code ?? 'unexpected'}` as const;
};
