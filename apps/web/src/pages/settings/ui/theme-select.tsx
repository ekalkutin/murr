import { useTheme } from 'next-themes';
import type React from 'react';

import { SettingSelect } from '@murr/ui/components/setting-select';
import { Theme } from '@murr/ui/theme';

import { useMessages } from '../../../shared/i18n';

export const ThemeSelect: React.FC = () => {
  const { theme = Theme.System, setTheme } = useTheme();
  const t = useMessages('settingsPage');

  return (
    <SettingSelect
      label={t('theme')}
      options={{
        [Theme.Light]: t('lightTheme'),
        [Theme.Dark]: t('darkTheme'),
        [Theme.System]: t('systemSetting'),
      }}
      value={theme}
      onValueChange={setTheme}
    />
  );
};
