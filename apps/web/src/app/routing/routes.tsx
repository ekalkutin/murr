import { Navigate, type RouteObject } from 'react-router';

import { AuthMode, AuthPage } from '../../pages/auth';
import { ErrorPage } from '../../pages/error';
import { HomePage } from '../../pages/home';
import { Routes } from '../../shared/config';

import { AccountLayout } from './account-layout';
import { GuestLayout } from './guest-layout';

export const routes: RouteObject[] = [
  {
    ErrorBoundary: ErrorPage,
    children: [
      {
        Component: GuestLayout,
        children: [
          { path: Routes.SignIn, element: <AuthPage mode={AuthMode.SignIn} /> },
          { path: Routes.SignUp, element: <AuthPage mode={AuthMode.SignUp} /> },
        ],
      },
      {
        Component: AccountLayout,
        children: [{ path: Routes.Home, Component: HomePage }],
      },
      { path: '*', element: <Navigate to={Routes.Home} replace /> },
    ],
  },
];
