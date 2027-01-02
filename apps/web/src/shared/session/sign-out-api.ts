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

type SignOut = { accountId: string; isEverywhere: boolean };

const signOutApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signOut: build.mutation<null, SignOut>({
      queryFn: async ({ accountId, isEverywhere }, _api, _options, request) => {
        const forget = () =>
          forgetDevice(createLinkServer(), createDeviceStore(), accountId);

        // Revoking the device ends the session, which the other sign-out needs.
        if (!isEverywhere) await forget();
        const { error } = await request({
          url: isEverywhere
            ? IdentityApi.SignOutEverywhere
            : IdentityApi.SignOut,
          method: 'POST',
        });
        if (error) return { error };

        if (isEverywhere) await forget();
        new AccountStorage(accountId).clear();
        return { data: null };
      },
      onQueryStarted: resetCacheOnSuccess,
    }),
  }),
});

/** All users of the hook share its state, so links can close in time. */
export const useSignOut = () => {
  const { id: accountId } = useAccount();
  const [signOut, { isError, isLoading, originalArgs }] =
    signOutApi.useSignOutMutation({ fixedCacheKey: 'sign-out' });
  return {
    signOut: () => void signOut({ accountId, isEverywhere: false }),
    signOutEverywhere: () => void signOut({ accountId, isEverywhere: true }),
    isLoading,
    hasFailed: isError && !originalArgs?.isEverywhere,
    hasFailedEverywhere: isError && !!originalArgs?.isEverywhere,
  };
};
