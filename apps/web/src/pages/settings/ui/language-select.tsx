import type React from 'react';
import { startTransition } from 'react';

import { SettingSelect } from '@murr/ui/components/setting-select';

import {
  languageNames,
  systemLanguage,
  useLanguage,
  useMessages,
} from '../../../shared/i18n';

export const LanguageSelect: React.FC = () => {
  const { preference, setLanguage } = useLanguage();
  const t = useMessages('settingsPage');

  return (
    <SettingSelect
      label={t('language')}
      options={{ ...languageNames, [systemLanguage]: t('systemLanguage') }}
      value={preference ?? systemLanguage}
      onValueChange={(value) => startTransition(() => setLanguage(value))}
    />
  );
};
