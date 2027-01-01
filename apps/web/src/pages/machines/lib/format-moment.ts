import type { Locale } from '../../../shared/i18n';

/** Leaves the date out when the moment is today. */
export const formatMoment = (value: string, locale: Locale): string => {
  const moment = new Date(value);
  const isToday = moment.toDateString() === new Date().toDateString();

  return new Intl.DateTimeFormat(locale, {
    ...(!isToday && { day: 'numeric', month: 'long' }),
    hour: 'numeric',
    minute: '2-digit',
  }).format(moment);
};
