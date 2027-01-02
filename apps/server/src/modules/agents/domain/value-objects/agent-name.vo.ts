import { agentNameSchema } from '@murr/contracts/server/agents';

import { AgentNameInvalid } from '../exceptions/index.js';

export class AgentName {
  readonly value: string;

  constructor(value: string) {
    const { success, data } = agentNameSchema.safeParse(value);
    if (!success) throw new AgentNameInvalid();
    this.value = data;
  }

  /** По нему сравнивают имена: `@Kitty` и `@kitty` — один агент. */
  public get key(): string {
    return this.value.toLowerCase();
  }
}
