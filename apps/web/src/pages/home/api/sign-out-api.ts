import { IdentityApi } from '@murr/contracts/server/identity';

import { baseApi } from '../../../shared/api';
import { resetCacheOnSuccess } from '../../../shared/session';

const signOutApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signOut: build.mutation<unknown, void>({
      query: () => ({ url: IdentityApi.SignOut, method: 'POST' }),
      onQueryStarted: resetCacheOnSuccess,
    }),
  }),
});

export const { useSignOutMutation } = signOutApi;
