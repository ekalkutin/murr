export const isNewerVersion = (version: string, current: string): boolean =>
  version.localeCompare(current, 'en', { numeric: true }) > 0;
