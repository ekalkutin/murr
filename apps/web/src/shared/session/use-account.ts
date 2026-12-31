import type { AccountDto } from '@murr/contracts/server/identity';

import { useGetAccountQuery } from './account-api';

export const useAccount = (): AccountDto => {
  const { data: account } = useGetAccountQuery();
  if (!account) throw new Error('useAccount requires a signed-in account');
  return account;
};
