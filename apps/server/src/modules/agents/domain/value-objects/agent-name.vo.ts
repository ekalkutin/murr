import { agentNameSchema, AgentsLimits } from '@murr/contracts/server/agents';

import { AgentNameInvalid } from '../exceptions/index.js';

export class AgentName {
  readonly value: string;

  constructor(value: string) {
    const { success, data } = agentNameSchema.safeParse(value);
    if (!success) throw new AgentNameInvalid();
    this.value = data;
  }

  /** `Kitty` → `Kitty-2`, если имя уже занято. */
  public withNumber(number: number): AgentName {
    const suffix = `-${number}`;
    const length = AgentsLimits.nameMaxLength - suffix.length;
    // Обрезать можно посреди имени, а дефис перед дефисом запрещён.
    const base = this.value.slice(0, length).toWellFormed();
    return new AgentName(
      `${base.replace(/[^\p{L}\p{M}\p{N}]+$/u, '')}${suffix}`,
    );
  }

  /** По нему сравнивают имена: `@Kitty` и `@kitty` — один агент. */
  public get key(): string {
    return this.value.toLowerCase();
  }
}
