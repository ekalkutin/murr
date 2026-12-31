import type { NamespaceRegistry } from '../../../shared/i18n';

export const settingsNamespaces = {
  settingsPage: {
    en: () => import('./settings-page.en'),
    ru: () => import('./settings-page.ru'),
  },
} satisfies NamespaceRegistry;
