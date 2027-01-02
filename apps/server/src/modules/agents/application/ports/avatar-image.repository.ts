import type { AvatarImage } from '../../domain/entities/index.js';
import type {
  AgentId,
  AvatarImageId,
} from '../../domain/value-objects/index.js';

export abstract class AvatarImageRepository {
  public abstract save(image: AvatarImage): Promise<void>;
  public abstract deleteByAgent(agentId: AgentId): Promise<void>;
  public abstract findById(id: AvatarImageId): Promise<AvatarImage | null>;
}
