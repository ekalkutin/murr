import {
  IdentityApi,
  type SignInDto,
  type SignUpDto,
} from '@murr/contracts/server/identity';

import { baseApi } from '../../../shared/api';
import { resetCacheOnSuccess } from '../../../shared/session';

const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signIn: build.mutation<unknown, SignInDto>({
      query: (body) => ({ url: IdentityApi.SignIn, method: 'POST', body }),
      onQueryStarted: resetCacheOnSuccess,
    }),
    signUp: build.mutation<unknown, SignUpDto>({
      query: (body) => ({ url: IdentityApi.SignUp, method: 'POST', body }),
      onQueryStarted: resetCacheOnSuccess,
    }),
  }),
});

export const { useSignInMutation, useSignUpMutation } = authApi;
