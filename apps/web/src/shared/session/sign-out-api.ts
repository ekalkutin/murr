import { IdentityApi } from '@murr/contracts/server/identity';
import {
  createDeviceStore,
  createLinkServer,
  forgetDevice,
} from '@murr/link/client';

import { baseApi } from '../api';

import { AccountStorage } from './account-storage';
import { resetCacheOnSuccess } from './reset-cache';
import { useAccount } from './use-account';

const signOutApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signOut: build.mutation<null, string>({
      queryFn: async (accountId, _api, _options, request) => {
        await forgetDevice(createLinkServer(), createDeviceStore(), accountId);
        const { error } = await request({
          url: IdentityApi.SignOut,
          method: 'POST',
        });
        if (error) return { error };

        new AccountStorage(accountId).clear();
        return { data: null };
      },
      onQueryStarted: resetCacheOnSuccess,
    }),
  }),
});

/** All users of the hook share its state, so links can close in time. */
export const useSignOut = () => {
  const { id } = useAccount();
  const [signOut, { isError, isLoading }] = signOutApi.useSignOutMutation({
    fixedCacheKey: 'sign-out',
  });
  return { signOut: () => void signOut(id), isError, isLoading };
};
