import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  accountSchema,
  IdentityApi,
  type SignUpDto,
} from '@murr/contracts/server/identity';

import { request } from '../../../shared/api';
import { setAccount } from '../../../shared/session';

export const useSignUp = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (dto: SignUpDto) =>
      accountSchema.parse(
        await request(IdentityApi.SignUp, { method: 'POST', body: dto }),
      ),
    onSuccess: (account) => setAccount(queryClient, account),
  });
};
