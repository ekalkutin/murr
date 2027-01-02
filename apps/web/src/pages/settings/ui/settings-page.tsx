import { SettingsIcon, UserIcon, XIcon } from 'lucide-react';
import React from 'react';
import { Link, NavLink, Outlet } from 'react-router';

import { Button } from '@murr/ui/primitives/button';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { PageHeader, PagePanel } from '../../../shared/ui';

const sections = [
  { to: Routes.GeneralSettings, label: 'general', icon: SettingsIcon },
  { to: Routes.AccountSettings, label: 'account', icon: UserIcon },
] as const;

export const SettingsPage: React.FC = () => {
  const t = useMessages('settingsPage');

  return (
    <React.Fragment>
      <PageHeader>
        <Button
          variant='ghost'
          size='icon'
          className='-mt-0.5 -mr-2.75 ml-auto rounded-full text-muted-foreground'
          aria-label={t('close')}
          nativeButton={false}
          render={<Link to={Routes.Home} />}
        >
          <XIcon />
        </Button>
      </PageHeader>
      <PagePanel>
        <div className='grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[17.5rem_minmax(0,1fr)] md:grid-rows-1'>
          <aside className='border-b px-2 pt-3 pb-2 md:border-r md:border-b-0 md:pt-4'>
            <h1 className='mb-3 px-2 text-lg/6 font-semibold select-none md:mb-4'>
              {t('title')}
            </h1>
            <nav aria-label={t('title')} className='grid gap-0.5'>
              {sections.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className='flex h-7 items-center gap-2 rounded-md px-2 text-sm tracking-normal text-description hover:bg-accent hover:text-foreground aria-[current=page]:bg-control-hover aria-[current=page]:text-foreground pointer-coarse:h-11 [&>svg]:text-muted-foreground hover:[&>svg]:text-foreground aria-[current=page]:[&>svg]:text-foreground'
                >
                  <Icon className='size-4 shrink-0' />
                  {t(label)}
                </NavLink>
              ))}
            </nav>
          </aside>
          <div className='overflow-y-auto px-4 py-6 md:px-6'>
            <div className='mx-auto max-w-240'>
              <Outlet />
            </div>
          </div>
        </div>
      </PagePanel>
    </React.Fragment>
  );
};
