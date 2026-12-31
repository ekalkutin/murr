import { Navigate, type RouteObject } from 'react-router';

import { accountRoute } from '../../entities/account';
import { AuthPage } from '../../pages/auth';
import { HomePage } from '../../pages/home';
import { UnavailablePage } from '../../pages/unavailable';

import { PageLoader } from './page-loader';

export const routes: RouteObject[] = [
  {
    HydrateFallback: PageLoader,
    ErrorBoundary: UnavailablePage,
    children: [
      { path: '/sign-in', Component: AuthPage },
      { path: '/sign-up', Component: AuthPage },
      {
        ...accountRoute,
        children: [{ path: '/', Component: HomePage }],
      },
      { path: '*', element: <Navigate to='/' replace /> },
    ],
  },
];
