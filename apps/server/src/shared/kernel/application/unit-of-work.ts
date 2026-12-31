/** Письма и внешние запросы не откатить: их место после `run`. */
export abstract class UnitOfWork {
  abstract run<T>(work: () => Promise<T>): Promise<T>;
}
