import React from 'react';
import { Navigate, Outlet, useMatch } from 'react-router';

import { McpReturnAddress } from '../../pages/chats';
import { isUnauthorized } from '../../shared/api';
import { Routes } from '../../shared/config';
import { useGetAccountQuery } from '../../shared/session';

import { PageLoader } from './page-loader';

export const AccountLayout: React.FC = () => {
  const { data: account, error } = useGetAccountQuery(undefined, {
    refetchOnFocus: true,
  });
  const isMcpReturn = useMatch(Routes.McpCallback) !== null;

  // Desktop opens the sign-in page in a browser that may have no session.
  if (isMcpReturn && isUnauthorized(error))
    return (
      <div className='flex h-dvh bg-background'>
        <McpReturnAddress />
      </div>
    );
  // An expired session keeps the last account next to the error.
  if (isUnauthorized(error))
    return (
      <React.Fragment>
        <Navigate to={Routes.SignIn} replace />
        <PageLoader />
      </React.Fragment>
    );
  if (account) return <Outlet />;
  if (error) throw error;
  return <PageLoader />;
};
