/** Основные коды SQLite, при которых то же самое позже может удаться. */
const BUSY_CODES: ReadonlySet<number> = new Set([5, 6]);
const UNAVAILABLE_CODES: ReadonlySet<number> = new Set([7, 8, 10, 13, 14]);

const codeOf = (error: unknown): number | null =>
  error instanceof Error && 'errcode' in error
    ? // В старших битах SQLite уточняет причину.
      Number(error.errcode) & 0xff
    : null;

/** Базу держит другая программа. */
export const isBusy = (error: unknown): boolean =>
  BUSY_CODES.has(codeOf(error) ?? 0);

/** Кончилось место, сломан диск или нет доступа. */
export const isUnavailable = (error: unknown): boolean =>
  UNAVAILABLE_CODES.has(codeOf(error) ?? 0);
