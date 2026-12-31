import type React from 'react';

import { ThemeSelect } from '../../../features/theme-switch';
import { useMessages } from '../../../shared/i18n';

import { LanguageSelect } from './language-select';
import { SettingRow } from './setting-row';
import { SettingsSection } from './settings-section';

export const GeneralSettings: React.FC = () => {
  const t = useMessages('settingsPage');

  return (
    <SettingsSection title={t('general')}>
      <SettingRow title={t('theme')} description={t('themeDescription')}>
        <ThemeSelect />
      </SettingRow>
      <SettingRow title={t('language')} description={t('languageDescription')}>
        <LanguageSelect />
      </SettingRow>
    </SettingsSection>
  );
};
