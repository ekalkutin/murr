import React from 'react';
import { Navigate, type RouteObject } from 'react-router';

import { AgentsPage, EditAgentPage, NewAgentPage } from '../../pages/agents';
import { AuthMode, AuthPage } from '../../pages/auth';
import { ErrorPage } from '../../pages/error';
import { MachinesPage } from '../../pages/machines';
import {
  AccountSettings,
  GeneralSettings,
  SettingsPage,
} from '../../pages/settings';
import { Routes } from '../../shared/config';
import { AppShell } from '../shell';

import { AccountLayout } from './account-layout';
import { GuestLayout } from './guest-layout';
import { PageLoader } from './page-loader';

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
            element: (
              <React.Fragment>
                <Navigate to={Routes.Agents} replace />
                <PageLoader />
              </React.Fragment>
            ),
          },
          {
            Component: AppShell,
            children: [
              { path: Routes.Agents, Component: AgentsPage },
              { path: Routes.NewAgent, Component: NewAgentPage },
              { path: Routes.EditAgent, Component: EditAgentPage },
              { path: Routes.Machines, Component: MachinesPage },
              {
                path: Routes.Settings,
                Component: SettingsPage,
                children: [
                  {
                    index: true,
                    element: <Navigate to={Routes.GeneralSettings} replace />,
                  },
                  { path: Routes.GeneralSettings, Component: GeneralSettings },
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
