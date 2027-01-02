import type { AccountId } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../../machines/index.js';
import type { AgentId } from '../../domain/value-objects/index.js';

export type AgentDeletion = Readonly<{
  agentId: AgentId;
  ownerId: AccountId;
  /** Папки проектов, которые были у агента. */
  folders: readonly string[];
}>;

/**
 * Помнит всех удалённых агентов аккаунта и машины, на которых от них ничего не
 * осталось. Остальные машины могли быть не в сети, а ту, что вернули после
 * восстановления базы, сервер в момент удаления мог и не знать.
 */
export abstract class AgentDeletionRepository {
  public abstract add(deletion: AgentDeletion): Promise<void>;
  public abstract findByOwner(ownerId: AccountId): Promise<AgentDeletion[]>;
  /** Чьим бы агент ни был. */
  public abstract has(agentId: AgentId): Promise<boolean>;
  /** Агенты, удаление которых машина подтвердила. */
  public abstract findConfirmed(machineId: MachineId): Promise<AgentId[]>;
  /** Незнакомого агента пропускает: базу могли восстановить из копии. */
  public abstract confirm(
    agentId: AgentId,
    machineId: MachineId,
  ): Promise<void>;
}
