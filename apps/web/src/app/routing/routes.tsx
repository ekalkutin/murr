import React from 'react';
import { Navigate, Outlet, type RouteObject } from 'react-router';

import { AgentsPage, EditAgentPage, NewAgentPage } from '../../pages/agents';
import { AuthMode, AuthPage } from '../../pages/auth';
import { ChatsPage, ChatsProvider, McpReturnPage } from '../../pages/chats';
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
              {
                // Links to machines outlast a move between pages.
                element: (
                  <ChatsProvider>
                    <Outlet />
                  </ChatsProvider>
                ),
                children: [
                  {
                    // One page, so that open tabs survive a move.
                    Component: ChatsPage,
                    children: [
                      { path: Routes.Chats, element: null },
                      { path: Routes.AllChats, element: null },
                      { path: Routes.ChatInAllChats, element: null },
                      { path: Routes.NewChat, element: null },
                      { path: Routes.AgentMemory, element: null },
                      { path: Routes.AgentSkills, element: null },
                      { path: Routes.AgentMcp, element: null },
                      { path: Routes.Chat, element: null },
                    ],
                  },
                  { path: Routes.McpCallback, Component: McpReturnPage },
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
                        element: (
                          <Navigate to={Routes.GeneralSettings} replace />
                        ),
                      },
                      {
                        path: Routes.GeneralSettings,
                        Component: GeneralSettings,
                      },
                      {
                        path: Routes.AccountSettings,
                        Component: AccountSettings,
                      },
                    ],
                  },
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
