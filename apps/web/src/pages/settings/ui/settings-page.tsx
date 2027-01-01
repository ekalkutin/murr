import { PanelRightIcon, SettingsIcon, UserIcon } from 'lucide-react';
import type React from 'react';
import { NavLink, Outlet } from 'react-router';

import { Routes } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';

const sections = [
  { to: Routes.GeneralSettings, label: 'general', icon: SettingsIcon },
  { to: Routes.DockSettings, label: 'dock', icon: PanelRightIcon },
  { to: Routes.AccountSettings, label: 'account', icon: UserIcon },
] as const;

export const SettingsPage: React.FC = () => {
  const t = useMessages('settingsPage');

  return (
    <div className='grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:grid-rows-1'>
      <aside className='border-b px-2 pt-4 pb-3 lg:border-r lg:border-b-0'>
        <h2 className='mb-3 px-2 text-lg/6 font-semibold tracking-[-0.02em]'>
          {t('title')}
        </h2>
        <nav aria-label={t('title')} className='flex gap-0.5 lg:flex-col'>
          {sections.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className='flex h-7 items-center gap-2 rounded-md px-2 text-sm text-description transition-colors hover:bg-sidebar-accent/50 aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-foreground pointer-coarse:h-11'
            >
              <Icon className='size-4 shrink-0' />
              {t(label)}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className='overflow-y-auto px-4 py-6 lg:px-6'>
        <div className='mx-auto max-w-[60rem]'>
          <Outlet />
        </div>
      </div>
    </div>
  );
};
