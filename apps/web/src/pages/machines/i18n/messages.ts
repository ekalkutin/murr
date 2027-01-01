import type { NamespaceRegistry } from '../../../shared/i18n';

export const machinesNamespaces = {
  machinesPage: {
    en: () => import('./machines-page.en'),
    ru: () => import('./machines-page.ru'),
  },
} satisfies NamespaceRegistry;
