import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { useAccount, useSignOutMutation } from '../../../shared/session';

import { SettingRow } from './setting-row';
import { SettingsSection } from './settings-section';

export const AccountSettings: React.FC = () => {
  const { email } = useAccount();
  const [signOut, { isError, isLoading }] = useSignOutMutation();
  const t = useMessages('settingsPage');

  return (
    <SettingsSection title={t('account')}>
      <SettingRow title={t('email')} description={email} />
      <SettingRow title={t('session')} description={t('sessionDescription')}>
        <Button
          variant='outline'
          className='rounded-md px-3 pointer-coarse:h-11'
          disabled={isLoading}
          onClick={() => void signOut()}
        >
          {t('signOut')}
        </Button>
        {isError && (
          <p role='alert' className='w-full text-sm text-destructive'>
            {t('signOutFailed')}
          </p>
        )}
      </SettingRow>
    </SettingsSection>
  );
};
