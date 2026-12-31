import { useMutation, useQueryClient } from '@tanstack/react-query';

import { IdentityApi } from '@murr/contracts/server/identity';

import { request } from '../../../shared/api';
import { accountQuery } from '../../../shared/session';

export const useSignOut = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => request(IdentityApi.SignOut, { method: 'POST' }),
    onSuccess: () => {
      // The next account must not see cached data of this one.
      queryClient.removeQueries();
      queryClient.setQueryData(accountQuery.queryKey, null);
    },
  });
};
