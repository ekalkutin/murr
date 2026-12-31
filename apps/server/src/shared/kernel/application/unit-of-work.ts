/** Письма и внешние запросы не откатить: их место после `run`. */
export abstract class UnitOfWork {
  public abstract run<T>(work: () => Promise<T>): Promise<T>;
}
