import { useSuspenseQuery } from '@tanstack/react-query';
import type React from 'react';
import { Navigate, Outlet } from 'react-router';

import { Routes } from '../../shared/config';
import { accountQuery } from '../../shared/session';

import { PageLoader } from './page-loader';

export const AccountLayout: React.FC = () => {
  const { data: account } = useSuspenseQuery(accountQuery);
  if (account) return <Outlet />;

  return (
    <>
      <Navigate to={Routes.SignIn} replace />
      <PageLoader />
    </>
  );
};
