import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { ApiError, ConnectionError } from '../../../shared/api';

const knownCodes = Object.values(IdentityErrorCode);

export const apiErrorKey = (error: unknown) => {
  if (error instanceof ConnectionError) return 'api.unavailable';

  const code =
    error instanceof ApiError &&
    knownCodes.find((knownCode) => knownCode === error.code);

  return `api.${code || 'unexpected'}` as const;
};
