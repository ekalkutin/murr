import type React from 'react';

import { ThemeToggle } from '@murr/ui/components/theme-toggle';

import { useMessages } from '../../../shared/i18n';

export const ThemeSwitch: React.FC = () => {
  const t = useMessages('themeSwitch');

  return (
    <ThemeToggle
      labels={{
        theme: t('theme'),
        light: t('light'),
        dark: t('dark'),
        system: t('system'),
      }}
    />
  );
};
