import type { NamespaceRegistry } from '../../../shared/i18n';

export const computersNamespaces = {
  computersPage: {
    en: () => import('./computers-page.en'),
    ru: () => import('./computers-page.ru'),
  },
} satisfies NamespaceRegistry;
