import type { Locale } from '../../../shared/i18n';

/** Creating a formatter takes longer than all the rest of a message. */
const formatters = new Map<string, Intl.DateTimeFormat>();

const format = (
  date: Date,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
): string => {
  const key = `${locale} ${JSON.stringify(options)}`;
  const formatter =
    formatters.get(key) ?? new Intl.DateTimeFormat(locale, options);
  formatters.set(key, formatter);
  return formatter.format(date);
};

const isToday = (date: Date): boolean =>
  date.toDateString() === new Date().toDateString();

const isThisYear = (date: Date): boolean =>
  date.getFullYear() === new Date().getFullYear();

export const formatTime = (at: string, locale: Locale): string =>
  format(new Date(at), locale, { hour: '2-digit', minute: '2-digit' });

/** The time of today, the date of other days. */
export const formatShortTime = (at: string, locale: Locale): string => {
  const date = new Date(at);
  if (isToday(date)) return formatTime(at, locale);
  return format(
    date,
    locale,
    isThisYear(date)
      ? { day: 'numeric', month: 'short' }
      : { dateStyle: 'short' },
  );
};

export const formatDateTime = (at: string, locale: Locale): string =>
  isToday(new Date(at))
    ? formatTime(at, locale)
    : `${formatShortTime(at, locale)}, ${formatTime(at, locale)}`;
