export const RestorationRefusal = {
  AnotherAccount: 'another-account',
  /** Машину отвязали, или её номер либо ключ достался другой. */
  NotRestorable: 'not-restorable',
  /** Прежний сервер возвращать машины не умеет. */
  Unsupported: 'unsupported',
} as const;
export type RestorationRefusal =
  (typeof RestorationRefusal)[keyof typeof RestorationRefusal];

/** Сервер не вернул машину. */
export class RestorationRefused extends Error {
  constructor(public readonly refusal: RestorationRefusal) {
    super(refusal);
  }
}
