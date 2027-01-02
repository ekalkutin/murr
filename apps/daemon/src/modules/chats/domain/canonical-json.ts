const sortKeys = (_key: string, value: unknown): unknown =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)),
      )
    : value;

/** Одинаковые данные дают одну строку, в каком бы порядке ни шли поля. */
export const toCanonicalJson = (value: unknown): string =>
  JSON.stringify(value, sortKeys);
