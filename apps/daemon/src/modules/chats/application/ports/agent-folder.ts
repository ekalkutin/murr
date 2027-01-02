/** Личная папка агента. */
export abstract class AgentFolder {
  /** Удаляет вместе со всеми файлами. Если её нет, ничего не делает. */
  public abstract delete(agentId: string): Promise<void>;
}
