import { createInstance } from 'i18next';

import {
  createNamespaceLoader,
  locales,
  systemLanguage,
  type Locale,
  type Preference,
} from '../../shared/i18n';

import { namespaces } from './namespaces';

const isLocale = (value: string | null | undefined): value is Locale =>
  locales.some((locale) => locale === value);

export const storageKey = 'murr-language';

export const readPreference = (): Preference | null => {
  try {
    const value = localStorage.getItem(storageKey);
    if (isLocale(value) || value === systemLanguage) return value;
  } catch {
    // Storage may be disabled.
  }
  return null;
};

export const systemLocale = (): Locale => {
  for (const tag of navigator.languages.length
    ? navigator.languages
    : [navigator.language]) {
    const language = tag.split('-')[0]?.toLowerCase();
    if (isLocale(language)) return language;
  }
  return 'en';
};

export const i18n = createInstance();
const initialPreference = readPreference();
void i18n.init({
  resources: {},
  defaultNS: false,
  lng:
    !initialPreference || initialPreference === systemLanguage
      ? systemLocale()
      : initialPreference,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export const loadMessages = createNamespaceLoader(i18n, namespaces);
