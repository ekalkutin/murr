import type { Locale } from '../../../shared/i18n';

const isToday = (date: Date): boolean =>
  date.toDateString() === new Date().toDateString();

const isThisYear = (date: Date): boolean =>
  date.getFullYear() === new Date().getFullYear();

export const formatTime = (at: string, locale: Locale): string =>
  new Date(at).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  });

/** The time of today, the date of other days. */
export const formatShortTime = (at: string, locale: Locale): string => {
  const date = new Date(at);
  if (isToday(date)) return formatTime(at, locale);
  return isThisYear(date)
    ? date.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
    : date.toLocaleDateString(locale, { dateStyle: 'short' });
};

export const formatDateTime = (at: string, locale: Locale): string =>
  isToday(new Date(at))
    ? formatTime(at, locale)
    : `${formatShortTime(at, locale)}, ${formatTime(at, locale)}`;
