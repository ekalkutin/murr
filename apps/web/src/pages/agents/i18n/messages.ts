import type { NamespaceRegistry } from '../../../shared/i18n';

export const agentsNamespaces = {
  agentsPage: {
    en: () => import('./agents-page.en'),
    ru: () => import('./agents-page.ru'),
  },
} satisfies NamespaceRegistry;
