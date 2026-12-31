import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  accountSchema,
  IdentityApi,
  type SignInDto,
} from '@murr/contracts/server/identity';

import { request } from '../../../shared/api';
import { accountQuery } from '../../../shared/session';

export const useSignIn = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (dto: SignInDto) =>
      accountSchema.parse(
        await request(IdentityApi.SignIn, { method: 'POST', body: dto }),
      ),
    onSuccess: (account) =>
      queryClient.setQueryData(accountQuery.queryKey, account),
  });
};
