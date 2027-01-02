import type React from 'react';
import { Suspense } from 'react';
import { Outlet } from 'react-router';

import { NewDeviceNotice } from '../../features/new-device';
import { PagePanel } from '../../shared/ui';

import { Rail } from './rail';
import { TopBar } from './top-bar';

export const AppShell: React.FC = () => {
  return (
    <div className='grid h-dvh grid-cols-[3.25rem_auto_minmax(0,1fr)] grid-rows-[2.375rem_minmax(0,1fr)_auto] bg-sidebar pr-1 md:grid-rows-[2.375rem_minmax(0,1fr)] md:pb-1 pointer-coarse:grid-rows-[3.25rem_minmax(0,1fr)_auto] pointer-coarse:md:grid-rows-[3.25rem_minmax(0,1fr)]'>
      <TopBar />
      <Rail />
      <main className='col-span-full row-span-2 row-start-1 ml-1 grid grid-cols-subgrid grid-rows-subgrid md:col-start-2 md:ml-0'>
        <Suspense fallback={<PagePanel />}>
          <Outlet />
        </Suspense>
      </main>
      <NewDeviceNotice />
    </div>
  );
};
