import { useQuery } from '@tanstack/react-query';
import type React from 'react';
import { Navigate, Outlet } from 'react-router';

import { Routes } from '../../shared/config';
import { accountQuery } from '../../shared/session';

export const GuestLayout: React.FC = () => {
  const { data: account } = useQuery(accountQuery);

  // The form stays on screen until the home page is ready.
  return (
    <>
      {account && <Navigate to={Routes.Home} replace />}
      <Outlet />
    </>
  );
};
