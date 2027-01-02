import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { useAccount, useSignOut } from '../../../shared/session';

import { SettingRow } from './setting-row';
import { SettingsSection } from './settings-section';
import { SignOutEverywhere } from './sign-out-everywhere';

export const AccountSettings: React.FC = () => {
  const { email } = useAccount();
  const { signOut, hasFailed, isLoading } = useSignOut();
  const t = useMessages('settingsPage');

  return (
    <SettingsSection title={t('account')}>
      <SettingRow title={t('email')} description={email} />
      <SettingRow
        title={t('session')}
        description={t('sessionDescription')}
        error={hasFailed ? t('signOutFailed') : undefined}
      >
        <Button variant='secondary' disabled={isLoading} onClick={signOut}>
          {t('signOut')}
        </Button>
      </SettingRow>
      <SignOutEverywhere />
    </SettingsSection>
  );
};
