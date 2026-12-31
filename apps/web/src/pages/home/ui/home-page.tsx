import type React from 'react';

import { MurrLogo, NightScene } from '@murr/ui/brand';

import { UpdateSettings } from '../../../features/app-update';
import { ThemeSwitch } from '../../../features/theme-switch';
import { useMessages } from '../../../shared/i18n';
import { useAccount } from '../../../shared/session';
import { useSignOutMutation } from '../api/sign-out-api';

import { AccountMenu } from './account-menu';

export const HomePage: React.FC = () => {
  const { email } = useAccount();
  const t = useMessages('homePage');
  const [signOut, { isError: signOutFailed }] = useSignOutMutation();

  return (
    <div className='flex min-h-svh flex-col font-reading tracking-[0.01rem]'>
      <title>Murr</title>
      <header className='flex items-center justify-between px-6 py-4'>
        <MurrLogo width={90} />
        <div className='flex items-center gap-1'>
          <UpdateSettings />
          <ThemeSwitch />
          <AccountMenu email={email} onSignOut={() => void signOut()} />
        </div>
      </header>
      {signOutFailed && (
        <p role='alert' className='px-6 text-center text-sm text-destructive'>
          {t('signOutFailed')}
        </p>
      )}
      <main className='flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-20 text-center'>
        <NightScene
          className='mb-6 h-56 w-full max-w-md overflow-hidden rounded-3xl'
          label={t('scene')}
          pose='work'
        />
        <h1 className='text-2xl font-semibold tracking-[-0.03em]'>
          {t('title')}
        </h1>
        <p className='max-w-full text-[15px] leading-[22px] wrap-break-word text-description'>
          {t('description', { email })}
        </p>
      </main>
    </div>
  );
};
