import type React from 'react';
import { Suspense } from 'react';
import { Outlet } from 'react-router';

import { DockEdge } from '@murr/platform';

import { useDockOverlay, useDockPreferences } from '../../features/agent-dock';

import { Rail } from './rail';
import { TopBar } from './top-bar';
import { WorkspaceDock } from './workspace-dock';

const dockPadding = {
  [DockEdge.Left]: 'md:pl-16',
  [DockEdge.Right]: 'md:pr-16',
};

export const WorkspaceShell: React.FC = () => {
  const { enabled, autoHide, edge } = useDockPreferences().preferences;
  const overlay = useDockOverlay();
  const dockRoom = !overlay && enabled && !autoHide && dockPadding[edge];

  return (
    <div className='grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] bg-sidebar font-reading tracking-[0.01rem] md:grid-cols-[3.25rem_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)]'>
      <TopBar />
      <Rail />
      <div className='relative grid min-h-0 min-w-0'>
        <main
          className={`mx-1 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-background transition-[padding] duration-300 md:mb-1 md:ml-0 ${dockRoom || ''}`}
        >
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </main>
        <Suspense fallback={null}>
          <WorkspaceDock />
        </Suspense>
      </div>
    </div>
  );
};
