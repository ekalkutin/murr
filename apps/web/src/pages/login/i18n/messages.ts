import type { NamespaceRegistry } from '../../../shared/i18n';

export const loginNamespaces = {
  loginPage: {
    en: () => import('./login-page.en'),
    ru: () => import('./login-page.ru'),
  },
  loginForm: {
    en: () => import('./login-form.en'),
    ru: () => import('./login-form.ru'),
  },
  languagePicker: {
    en: () => import('./language-picker.en'),
    ru: () => import('./language-picker.ru'),
  },
} satisfies NamespaceRegistry;
