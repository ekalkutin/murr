import type {
  AccountId,
  WorkspaceId,
} from '../../../../shared/kernel/index.js';
import type { Machine } from '../../domain/entities/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';

export abstract class MachineRepository {
  public abstract save(machine: Machine): Promise<void>;
  /** Не `save()`: запоздалая запись не должна вернуть отвязанную машину. */
  public abstract markSeen(id: MachineId, seenAt: Date): Promise<void>;
  public abstract delete(id: MachineId): Promise<void>;
  public abstract findById(id: MachineId): Promise<Machine | null>;
  public abstract findByOwner(
    ownerId: AccountId,
    workspaceId: WorkspaceId,
  ): Promise<Machine[]>;
}
