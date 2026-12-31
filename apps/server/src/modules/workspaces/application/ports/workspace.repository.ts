import type { AccountId } from '../../../../shared/kernel/index.js';
import type { Workspace } from '../../domain/entities/index.js';

export abstract class WorkspaceRepository {
  public abstract save(workspace: Workspace): Promise<void>;
  public abstract findByMember(accountId: AccountId): Promise<Workspace[]>;
}
