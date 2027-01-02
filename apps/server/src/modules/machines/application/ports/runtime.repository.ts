import type { RuntimeId } from '../../../../shared/kernel/index.js';
import type { Runtime } from '../../domain/entities/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';

export abstract class RuntimeRepository {
  /** До конца транзакции никто другой не меняет runtime этой машины. */
  public abstract lockByMachine(id: MachineId): Promise<void>;
  public abstract save(runtime: Runtime): Promise<void>;
  public abstract findById(id: RuntimeId): Promise<Runtime | null>;
  public abstract findByMachines(ids: MachineId[]): Promise<Runtime[]>;
}
