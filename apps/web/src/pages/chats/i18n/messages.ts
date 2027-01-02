import type { NamespaceRegistry } from '../../../shared/i18n';

export const chatsNamespaces = {
  chats: {
    en: () => import('./chats.en'),
    ru: () => import('./chats.ru'),
  },
} satisfies NamespaceRegistry;
