import type { NamespaceRegistry } from '../../../shared/i18n';

export const chatsNamespaces = {
  chats: {
    en: () => import('./chats.en'),
    ru: () => import('./chats.ru'),
  },
  agentMemory: {
    en: () => import('./agent-memory.en'),
    ru: () => import('./agent-memory.ru'),
  },
} satisfies NamespaceRegistry;
