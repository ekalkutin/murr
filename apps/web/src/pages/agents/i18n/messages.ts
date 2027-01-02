import type { NamespaceRegistry } from '../../../shared/i18n';

export const agentsNamespaces = {
  agentsPage: {
    en: () => import('./agents-page.en'),
    ru: () => import('./agents-page.ru'),
  },
  agentForm: {
    en: () => import('./agent-form.en'),
    ru: () => import('./agent-form.ru'),
  },
} satisfies NamespaceRegistry;
