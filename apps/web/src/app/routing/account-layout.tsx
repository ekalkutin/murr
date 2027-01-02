import React from 'react';
import { Navigate, Outlet } from 'react-router';

import { isUnauthorized } from '../../shared/api';
import { Routes } from '../../shared/config';
import { useGetAccountQuery } from '../../shared/session';

import { PageLoader } from './page-loader';

export const AccountLayout: React.FC = () => {
  const { data: account, error } = useGetAccountQuery(undefined, {
    refetchOnFocus: true,
  });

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
