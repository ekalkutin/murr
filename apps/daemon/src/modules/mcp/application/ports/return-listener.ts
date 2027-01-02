/** Принимает браузер, который вернулся со страницы сервиса на эту машину. */
export abstract class ReturnListener {
  /** `finish` говорит, удался ли вход. Если порт занят, молча не открывается. */
  public abstract open(finish: (query: string) => Promise<boolean>): void;
  public abstract close(): void;
}
