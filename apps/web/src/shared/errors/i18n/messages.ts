import type { NamespaceRegistry } from '../../i18n';

export const errorNamespaces = {
  errors: {
    en: () => import('./errors.en'),
    ru: () => import('./errors.ru'),
  },
} satisfies NamespaceRegistry;
