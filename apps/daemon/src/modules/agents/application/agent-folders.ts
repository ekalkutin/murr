/** Личные папки агентов. */
export abstract class AgentFolders {
  /** Создаёт папку, если её ещё нет, и возвращает полный путь. */
  public abstract provide(agentId: string): Promise<string>;
  /**
   * Удаляет папку со всеми файлами. Если в ней лежит папка проекта,
   * не трогает ничего и пишет об этом в журнал. Бросает ошибку, если узнать это
   * нельзя.
   */
  public abstract delete(agentId: string): Promise<void>;
}
