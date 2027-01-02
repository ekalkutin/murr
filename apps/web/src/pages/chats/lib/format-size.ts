import type { Locale } from '../../../shared/i18n';

const KILOBYTE = 1024;
const MEGABYTE = KILOBYTE * KILOBYTE;

const formatUnit = (value: number, unit: string, locale: Locale): string =>
  new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    maximumFractionDigits: 1,
  }).format(value);

export const formatSize = (bytes: number, locale: Locale): string => {
  if (bytes < KILOBYTE) return formatUnit(bytes, 'byte', locale);
  if (bytes < MEGABYTE) return formatUnit(bytes / KILOBYTE, 'kilobyte', locale);
  return formatUnit(bytes / MEGABYTE, 'megabyte', locale);
};
