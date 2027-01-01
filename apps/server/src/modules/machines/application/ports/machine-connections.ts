import type { MachineId } from '../../domain/value-objects/index.js';

export type MachineConnection = Readonly<{
  close: (code?: number) => void;
}>;

/** Открытые соединения машин. Машина в сети, пока её соединение здесь. */
export abstract class MachineConnections {
  /** Закрывает прежнее соединение этой машины, если оно было. */
  public abstract add(id: MachineId, connection: MachineConnection): void;
  /** Не трогает соединение, которое уже пришло на смену. */
  public abstract remove(id: MachineId, connection: MachineConnection): void;
  public abstract has(id: MachineId): boolean;
  /** Сообщает машине, что её отвязали, и закрывает соединение. */
  public abstract closeUnpaired(id: MachineId): void;
}
