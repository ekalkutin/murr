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
import { Skeleton } from '@murr/ui/primitives/skeleton';

import { useGetWorkspacesQuery } from '../../shared/api';
import { Routes } from '../../shared/config';
import { useMessages } from '../../shared/i18n';
import { useAccount, useSignOutMutation } from '../../shared/session';

import { WorkspaceTile } from './workspace-tile';

export const AccountMenu: React.FC = () => {
  const { email } = useAccount();
  const { data: workspaces, isLoading, isError } = useGetWorkspacesQuery();
  const [signOut, { isError: signOutFailed }] = useSignOutMutation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const t = useMessages('shell');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('account')}
        className='grid size-11 place-items-center rounded-md transition-colors md:size-9 pointer-coarse:size-11 hover:bg-sidebar-accent aria-expanded:bg-sidebar-accent'
      >
        <WorkspaceTile name={workspaces?.[0]?.name ?? email} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? 'top' : 'right'}
        align='end'
        sideOffset={10}
        className='w-72 rounded-xl p-1.5'
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className='truncate px-2.5 py-1.5 text-sm text-foreground'>
            {email}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className='px-2.5'>
            {t('workspace')}
          </DropdownMenuLabel>
          {isLoading && <Skeleton className='mx-2.5 my-1.5 h-6' />}
          {isError && (
            <p role='alert' className='px-2.5 py-1.5 text-sm text-destructive'>
              {t('workspacesFailed')}
            </p>
          )}
          {workspaces?.map(({ id, name }) => (
            <div key={id} className='flex h-9 items-center gap-2 px-2.5'>
              <WorkspaceTile name={name} />
              <span className='truncate text-[15px]'>{name}</span>
            </div>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className='min-h-8 gap-2 rounded-lg px-2.5 text-[15px] pointer-coarse:min-h-11'
          onClick={() => void navigate(Routes.Settings)}
        >
          <SettingsIcon />
          {t('settings')}
        </DropdownMenuItem>
        <DropdownMenuItem
          className='min-h-8 gap-2 rounded-lg px-2.5 text-[15px] pointer-coarse:min-h-11'
          closeOnClick={false}
          onClick={() => void signOut()}
        >
          <LogOutIcon />
          {t('signOut')}
        </DropdownMenuItem>
        {signOutFailed && (
          <p role='alert' className='px-2.5 py-1.5 text-sm text-destructive'>
            {t('signOutFailed')}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
