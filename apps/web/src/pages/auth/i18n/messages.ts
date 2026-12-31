import type { NamespaceRegistry } from '../../../shared/i18n';

export const authNamespaces = {
  authPage: {
    en: () => import('./auth-page.en'),
    ru: () => import('./auth-page.ru'),
  },
  authErrors: {
    en: () => import('./auth-errors.en'),
    ru: () => import('./auth-errors.ru'),
  },
  credentialsForm: {
    en: () => import('./credentials-form.en'),
    ru: () => import('./credentials-form.ru'),
  },
  signInForm: {
    en: () => import('./sign-in-form.en'),
    ru: () => import('./sign-in-form.ru'),
  },
  signUpForm: {
    en: () => import('./sign-up-form.en'),
    ru: () => import('./sign-up-form.ru'),
  },
  languagePicker: {
    en: () => import('./language-picker.en'),
    ru: () => import('./language-picker.ru'),
  },
} satisfies NamespaceRegistry;
