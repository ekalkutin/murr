import type React from 'react';
import { useEffect, useLayoutEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';

import {
  LanguageContext,
  systemLanguage,
  type Preference,
} from '../../shared/i18n';

import {
  i18n,
  loadMessages,
  readPreference,
  storageKey,
  systemLocale,
} from './init-i18next';

type Props = {
  children: React.ReactNode;
};

export const LanguageProvider: React.FC<Props> = (props) => {
  const { children } = props;
  const [preference, setPreference] = useState(readPreference);
  const [system, setSystem] = useState(systemLocale);
  const locale =
    !preference || preference === systemLanguage ? system : preference;

  useEffect(() => {
    const updateSystem = () => setSystem(systemLocale());
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null)
        setPreference(readPreference());
    };
    window.addEventListener('languagechange', updateSystem);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('languagechange', updateSystem);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useLayoutEffect(() => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
    document.documentElement.lang = locale;
  }, [locale]);

  const setLanguage = (value: Preference) => {
    setPreference(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // Keep the selection for this session.
    }
  };

  return (
    <LanguageContext
      value={{ preference, system, locale, loadMessages, setLanguage }}
    >
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </LanguageContext>
  );
};
