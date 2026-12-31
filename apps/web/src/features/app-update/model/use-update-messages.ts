import { use } from 'react';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '../../../shared/i18n';

export const useUpdateMessages = () => {
  const { locale, loadMessages } = useLanguage();
  use(loadMessages('appUpdate', locale));
  return useTranslation('appUpdate', { lng: locale }).t;
};
