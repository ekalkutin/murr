import type { NamespaceRegistry } from '../../../shared/i18n';

export const agentDockNamespaces = {
  agentDock: {
    en: () => import('./agent-dock.en'),
    ru: () => import('./agent-dock.ru'),
  },
} satisfies NamespaceRegistry;
