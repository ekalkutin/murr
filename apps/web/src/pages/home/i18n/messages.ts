import type { NamespaceRegistry } from '../../../shared/i18n';

export const homeNamespaces = {
  homePage: {
    en: () => import('./home-page.en'),
    ru: () => import('./home-page.ru'),
  },
} satisfies NamespaceRegistry;
