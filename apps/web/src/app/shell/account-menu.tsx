import { LogOutIcon, SettingsIcon } from 'lucide-react';
import type React from 'react';
import { useNavigate } from 'react-router';

import { useIsMobile } from '@murr/ui/hooks/use-mobile';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { Routes } from '../../shared/config';
import { useMessages } from '../../shared/i18n';
import { useAccount, useSignOutMutation } from '../../shared/session';

import { AccountTile } from './account-tile';

export const AccountMenu: React.FC = () => {
  const { email } = useAccount();
  const [signOut, { isError }] = useSignOutMutation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const t = useMessages('shell');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('account')}
        className='grid size-11 place-items-center rounded-md transition-colors duration-fast ease-wheel md:size-9 pointer-coarse:size-11 hover:bg-accent aria-expanded:bg-sidebar-accent'
      >
        <AccountTile email={email} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? 'top' : 'right'}
        align='end'
        sideOffset={10}
        className='w-72'
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className='truncate'>{email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void navigate(Routes.Settings)}>
          <SettingsIcon />
          {t('settings')}
        </DropdownMenuItem>
        <DropdownMenuItem closeOnClick={false} onClick={() => void signOut()}>
          <LogOutIcon />
          {t('signOut')}
        </DropdownMenuItem>
        {isError && (
          <p role='alert' className='px-2.5 py-1.5 text-sm text-destructive'>
            {t('signOutFailed')}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
