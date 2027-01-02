import type { Runtime } from '../../domain/entities/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';

export abstract class RuntimeRepository {
  public abstract save(runtime: Runtime): Promise<void>;
  public abstract findByMachines(ids: MachineId[]): Promise<Runtime[]>;
}
