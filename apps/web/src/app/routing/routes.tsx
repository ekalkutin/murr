import { Navigate, type RouteObject } from 'react-router';

import { AgentsPage } from '../../pages/agents';
import { AuthMode, AuthPage } from '../../pages/auth';
import { ComputersPage } from '../../pages/computers';
import { ErrorPage } from '../../pages/error';
import {
  AccountSettings,
  DockSettings,
  GeneralSettings,
  SettingsPage,
} from '../../pages/settings';
import { Routes } from '../../shared/config';
import { WorkspaceShell } from '../shell';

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
        children: [
          {
            path: Routes.Home,
            element: <Navigate to={Routes.Agents} replace />,
          },
          {
            Component: WorkspaceShell,
            children: [
              { path: Routes.Agents, Component: AgentsPage },
              { path: Routes.Computers, Component: ComputersPage },
              {
                path: Routes.Settings,
                Component: SettingsPage,
                children: [
                  {
                    index: true,
                    element: <Navigate to={Routes.GeneralSettings} replace />,
                  },
                  { path: Routes.GeneralSettings, Component: GeneralSettings },
                  { path: Routes.DockSettings, Component: DockSettings },
                  { path: Routes.AccountSettings, Component: AccountSettings },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <Navigate to={Routes.Home} replace /> },
    ],
  },
];
