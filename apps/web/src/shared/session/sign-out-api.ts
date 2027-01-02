import { IdentityApi } from '@murr/contracts/server/identity';

import { baseApi } from '../api';

import { resetCacheOnSuccess } from './reset-cache';

const signOutApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signOut: build.mutation<unknown, void>({
      query: () => ({ url: IdentityApi.SignOut, method: 'POST' }),
      onQueryStarted: resetCacheOnSuccess,
    }),
    signOutEverywhere: build.mutation<unknown, void>({
      query: () => ({ url: IdentityApi.SignOutEverywhere, method: 'POST' }),
      onQueryStarted: resetCacheOnSuccess,
    }),
  }),
});

export const { useSignOutMutation, useSignOutEverywhereMutation } = signOutApi;
