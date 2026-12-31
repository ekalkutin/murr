import { Navigate, type RouteObject } from 'react-router';

import { LoginPage } from '../../pages/login';

export const routes: RouteObject[] = [
  { path: '/login', Component: LoginPage },
  { path: '*', element: <Navigate to='/login' replace /> },
];
