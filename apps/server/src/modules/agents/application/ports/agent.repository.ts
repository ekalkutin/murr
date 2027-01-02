import type { AccountId, RuntimeId } from '../../../../shared/kernel/index.js';
import type { Agent, AvatarImage } from '../../domain/entities/index.js';
import type {
  AgentId,
  AgentName,
  AvatarImageId,
} from '../../domain/value-objects/index.js';

export abstract class AgentRepository {
  /**
   * До конца транзакции другие изменения агентов этого аккаунта ждут.
   * Иначе запоздалый `save()` вернул бы удалённого агента или занял чужое имя.
   */
  public abstract lockByOwner(ownerId: AccountId): Promise<void>;
  /** Сохраняет и новую картинку аватара, а прежнюю удаляет. */
  public abstract save(agent: Agent): Promise<void>;
  public abstract delete(id: AgentId): Promise<void>;
  public abstract findById(id: AgentId): Promise<Agent | null>;
  public abstract findByName(
    ownerId: AccountId,
    name: AgentName,
  ): Promise<Agent | null>;
  public abstract findByOwner(ownerId: AccountId): Promise<Agent[]>;
  public abstract findByRuntimes(runtimeIds: RuntimeId[]): Promise<Agent[]>;
  public abstract findAvatarImage(
    ownerId: AccountId,
    id: AvatarImageId,
  ): Promise<AvatarImage | null>;
}
