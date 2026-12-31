import type { TypeOptions } from 'i18next';
import { createContext, useContext } from 'react';

import type { Locale } from './namespace-registry';

export type Namespace = keyof TypeOptions['resources'];
export type Preference = Locale | 'system';

export const LanguageContext = createContext<{
  preference: Preference | null;
  system: Locale;
  locale: Locale;
  loadMessages: (name: Namespace, locale: Locale) => Promise<void>;
  setLanguage: (value: Preference) => void;
} | null>(null);

export const useLanguage = () => {
  const settings = useContext(LanguageContext);
  if (!settings) throw new Error('LanguageProvider is missing');
  return settings;
};
