/** Хранилище сейчас не может ничего записать, позже та же запись удастся. */
export class ChatsNotSaved extends Error {
  constructor(
    /** База занята другой программой. Иначе кончилось место или сломан диск. */
    public readonly isBusy: boolean,
    cause: Error,
  ) {
    super(cause.message, { cause });
  }
}
