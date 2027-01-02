/** Личная папка агента. */
export abstract class AgentFolder {
  /**
   * Удаляет вместе со всеми файлами. Если её нет, ничего не делает. По сигналу
   * бросает ошибку и не удаляет, если ещё не начала.
   */
  public abstract delete(agentId: string, signal: AbortSignal): Promise<void>;
}
