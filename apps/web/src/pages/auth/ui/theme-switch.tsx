import type React from 'react';

import { ThemeToggle } from '@murr/ui/components/theme-toggle';

import { useMessages } from '../../../shared/i18n';

export const ThemeSwitch: React.FC = () => {
  const t = useMessages('authPage');

  return (
    <ThemeToggle
      labels={{
        theme: t('theme'),
        light: t('lightTheme'),
        dark: t('darkTheme'),
        system: t('systemTheme'),
      }}
    />
  );
};
