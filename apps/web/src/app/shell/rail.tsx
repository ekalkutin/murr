import { BotIcon, MonitorIcon, SettingsIcon } from 'lucide-react';
import type React from 'react';

import { Separator } from '@murr/ui/primitives/separator';

import { Routes } from '../../shared/config';
import { useMessages } from '../../shared/i18n';

import { AccountMenu } from './account-menu';
import { RailLink } from './rail-link';

export const Rail: React.FC = () => {
  const t = useMessages('shell');

  return (
    <nav
      aria-label={t('sections')}
      className='order-last flex items-center justify-around gap-1 py-1.5 md:order-none md:flex-col md:justify-start md:pt-1 md:pb-3'
    >
      <RailLink to={Routes.Agents} label={t('agents')} icon={BotIcon} />
      <RailLink
        to={Routes.Computers}
        label={t('computers')}
        icon={MonitorIcon}
      />
      <div className='contents md:mt-auto md:flex md:flex-col md:items-center md:gap-1.5'>
        <RailLink
          to={Routes.Settings}
          label={t('settings')}
          icon={SettingsIcon}
        />
        <Separator className='hidden data-horizontal:w-6 md:my-0.5 md:block' />
        <AccountMenu />
      </div>
    </nav>
  );
};
