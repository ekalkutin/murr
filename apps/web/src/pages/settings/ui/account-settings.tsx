import type React from 'react';

import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import { useAccount, useSignOut } from '../../../shared/session';

import { SettingRow } from './setting-row';
import { SettingsSection } from './settings-section';

export const AccountSettings: React.FC = () => {
  const { email } = useAccount();
  const { signOut, isError, isLoading } = useSignOut();
  const t = useMessages('settingsPage');

  return (
    <SettingsSection title={t('account')}>
      <SettingRow title={t('email')} description={email} />
      <SettingRow
        title={t('session')}
        description={t('sessionDescription')}
        error={isError ? t('signOutFailed') : undefined}
      >
        <Button variant='secondary' disabled={isLoading} onClick={signOut}>
          {t('signOut')}
        </Button>
      </SettingRow>
    </SettingsSection>
  );
};
