import { Navigate, type RouteObject } from 'react-router';

import { AuthPage } from '../../pages/auth';
import { ErrorPage } from '../../pages/error';
import { HomePage } from '../../pages/home';
import { Routes } from '../../shared/config';
import { accountRoute, guestRoute } from '../../shared/session';

import { PageLoader } from './page-loader';

export const routes: RouteObject[] = [
  {
    HydrateFallback: PageLoader,
    ErrorBoundary: ErrorPage,
    children: [
      {
        ...guestRoute,
        children: [
          { path: Routes.SignIn, element: <AuthPage mode='sign-in' /> },
          { path: Routes.SignUp, element: <AuthPage mode='sign-up' /> },
        ],
      },
      {
        ...accountRoute,
        children: [{ path: Routes.Home, Component: HomePage }],
      },
      { path: '*', element: <Navigate to={Routes.Home} replace /> },
    ],
  },
];
