import {
  accountSchema,
  IdentityApi,
  type AccountDto,
} from '@murr/contracts/server/identity';

import { baseApi } from '../api';

export const accountApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAccount: build.query<AccountDto, void>({
      query: () => IdentityApi.Me,
      responseSchema: accountSchema,
    }),
  }),
});

export const { useGetAccountQuery } = accountApi;
