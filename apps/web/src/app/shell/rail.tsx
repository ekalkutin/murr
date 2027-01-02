import {
  BotIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  MonitorIcon,
  SettingsIcon,
} from 'lucide-react';
import React from 'react';

import { Separator } from '@murr/ui/primitives/separator';

import { Routes } from '../../shared/config';
import { useMessages } from '../../shared/i18n';
import { HAS_CHATS } from '../chats-availability';

import { AccountMenu } from './account-menu';
import { RailLink } from './rail-link';

export const Rail: React.FC = () => {
  const t = useMessages('shell');

  return (
    <nav
      aria-label={t('sections')}
      className='col-span-full row-start-3 flex items-center justify-around gap-1 py-1.5 md:col-span-1 md:row-start-2 md:flex-col md:justify-start md:pt-1 md:pb-2'
    >
      {HAS_CHATS && (
        <React.Fragment>
          <RailLink
            to={Routes.Chats}
            label={t('chats')}
            icon={MessageCircleIcon}
          />
          <RailLink
            to={Routes.AllChats}
            label={t('allChats')}
            icon={MessagesSquareIcon}
          />
        </React.Fragment>
      )}
      <RailLink to={Routes.Agents} label={t('agents')} icon={BotIcon} />
      <RailLink to={Routes.Machines} label={t('machines')} icon={MonitorIcon} />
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
