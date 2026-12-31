import type React from 'react';
import { Suspense } from 'react';
import { Outlet } from 'react-router';

import { Rail } from './rail';
import { TopBar } from './top-bar';

export const WorkspaceShell: React.FC = () => {
  return (
    <div className='grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] bg-sidebar font-reading tracking-[0.01rem] md:grid-cols-[3.25rem_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)]'>
      <TopBar />
      <Rail />
      <main className='mx-1 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-background md:mb-1 md:ml-0'>
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
};
