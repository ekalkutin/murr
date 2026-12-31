import { use } from 'react';
import { useTranslation } from 'react-i18next';

import { useLanguage, type Namespace } from './language';
import type { Locale } from './namespace-registry';

/** Suspends until the messages are loaded. */
export const useMessages = <N extends Namespace>(
  namespace: N,
  locale?: Locale,
) => {
  const language = useLanguage();
  const lng = locale ?? language.locale;
  use(language.loadMessages(namespace, lng));

  return useTranslation(namespace, { lng }).t;
};
