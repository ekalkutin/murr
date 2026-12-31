import type React from 'react';
import { Navigate, Outlet } from 'react-router';

import { Routes } from '../../shared/config';
import { useGetAccountQuery } from '../../shared/session';

export const GuestLayout: React.FC = () => {
  const { isSuccess: signedIn } = useGetAccountQuery(undefined, {
    refetchOnFocus: true,
  });

  // The form stays on screen until the home page is ready.
  return (
    <>
      {signedIn && <Navigate to={Routes.Home} replace />}
      <Outlet />
    </>
  );
};
