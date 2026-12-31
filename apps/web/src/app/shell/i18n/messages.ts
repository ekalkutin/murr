import type { NamespaceRegistry } from '../../../shared/i18n';

export const shellNamespaces = {
  shell: {
    en: () => import('./shell.en'),
    ru: () => import('./shell.ru'),
  },
} satisfies NamespaceRegistry;
