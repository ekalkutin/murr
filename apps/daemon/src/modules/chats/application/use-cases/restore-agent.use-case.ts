import type { ChatStore } from '../ports/index.js';

export class RestoreAgentUseCase {
  constructor(private readonly store: ChatStore) {}

  public execute(agentId: string): void {
    const { store } = this;
    if (!store.isAgentDeleted(agentId) || store.hasUnerasedChats(agentId))
      return;
    store.write(() => store.restoreAgent(agentId));
  }
}
