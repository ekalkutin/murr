import type { NamespaceRegistry } from '../../../shared/i18n';

export const themeSwitchNamespaces = {
  themeSwitch: {
    en: () => import('./theme-switch.en'),
    ru: () => import('./theme-switch.ru'),
  },
} satisfies NamespaceRegistry;
