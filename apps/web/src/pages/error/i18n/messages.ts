import type { NamespaceRegistry } from '../../../shared/i18n';

import en from './error-page.en';
import ru from './error-page.ru';

// Bundled with the app, because this page also opens without a network.
export const errorPageNamespaces = {
  errorPage: {
    en: async () => ({ default: en }),
    ru: async () => ({ default: ru }),
  },
} satisfies NamespaceRegistry;
