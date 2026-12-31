import type { NamespaceRegistry } from '../../../shared/i18n';

export const appUpdateNamespaces = {
  appUpdate: {
    en: () => import('./app-update.en'),
    ru: () => import('./app-update.ru'),
  },
} satisfies NamespaceRegistry;
