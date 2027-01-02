import type { AccountId } from '../../../../shared/kernel/index.js';
import type { Agent } from '../../domain/entities/index.js';
import type { AgentId, AgentName } from '../../domain/value-objects/index.js';

export abstract class AgentRepository {
  public abstract save(agent: Agent): Promise<void>;
  public abstract delete(id: AgentId): Promise<void>;
  public abstract findById(id: AgentId): Promise<Agent | null>;
  public abstract findByName(
    ownerId: AccountId,
    name: AgentName,
  ): Promise<Agent | null>;
  public abstract findByOwner(ownerId: AccountId): Promise<Agent[]>;
}
