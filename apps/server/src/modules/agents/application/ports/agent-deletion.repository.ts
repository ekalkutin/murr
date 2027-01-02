import type { MachineId } from '../../../machines/index.js';
import type { AgentId } from '../../domain/value-objects/index.js';

/**
 * Машины, на которых от удалённого агента ещё могли остаться чаты и папка. Узнать
 * о нём машина не в сети сможет, только когда подключится.
 */
export abstract class AgentDeletionRepository {
  public abstract add(agentId: AgentId, machineIds: MachineId[]): Promise<void>;
  public abstract findByMachine(machineId: MachineId): Promise<AgentId[]>;
  public abstract remove(agentId: AgentId, machineId: MachineId): Promise<void>;
}
