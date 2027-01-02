export class AgentName {
  constructor(readonly value: string) {}

  /** По нему сравнивают имена: `@Kitty` и `@kitty` — один агент. */
  public get key(): string {
    return this.value.toLowerCase();
  }
}
