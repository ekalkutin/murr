import { IdentityApi } from '@murr/contracts/server/identity';
import { createDeviceStore, createLinkServer } from '@murr/link/client';

import { baseApi } from '../api';

import { AccountStorage } from './account-storage';
import { resetCacheOnSuccess } from './reset-cache';
import { useAccount } from './use-account';

const signOutApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signOut: build.mutation<null, string>({
      queryFn: async (accountId, _api, _options, request) => {
        const devices = createDeviceStore();
        // Without IndexedDB there is no device to forget.
        const device = await devices.find(accountId).catch(() => null);
        // Only a signed-in account may revoke. Signing out matters more.
        if (device)
          await createLinkServer()
            .revokeDevice(device.id)
            .catch(() => undefined);

        const { error } = await request({
          url: IdentityApi.SignOut,
          method: 'POST',
        });
        if (error) return { error };

        new AccountStorage(accountId).clear();
        if (device)
          await devices.discard(accountId, device.id).catch(() => undefined);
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
