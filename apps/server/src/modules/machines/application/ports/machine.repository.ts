import type { MachineUpdateStatus } from '@murr/contracts/server/machines';

import type { AccountId } from '../../../../shared/kernel/index.js';
import type { Machine } from '../../domain/entities/index.js';
import type {
  MachineId,
  MachinePublicKey,
} from '../../domain/value-objects/index.js';

export type MachineReport = Readonly<{
  /** Не меняется, пока daemon подключён. */
  version?: string;
  updateStatus: MachineUpdateStatus | null;
}>;

export abstract class MachineRepository {
  /** До конца транзакции никто другой не займёт этот номер. */
  public abstract lockById(id: MachineId): Promise<void>;
  /** Не сохраняет то, что пишут `markSeen()` и `saveReport()`. */
  public abstract save(machine: Machine): Promise<void>;
  /**
   * Не `save()`: запоздалая запись не должна вернуть отвязанную машину.
   * Возвращает `false`, если машины уже нет.
   */
  public abstract markSeen(id: MachineId, seenAt: Date): Promise<boolean>;
  /** Как `markSeen()`, возвращает `false`, если машины уже нет. */
  public abstract saveReport(
    id: MachineId,
    report: MachineReport,
  ): Promise<boolean>;
  /** Удаляет машину и запоминает её ключ: отвязанной назовём только её. */
  public abstract unpair(id: MachineId): Promise<void>;
  /** `null`, если машину не отвязывали, в том числе если о ней не слышали. */
  public abstract findUnpairedKey(
    id: MachineId,
  ): Promise<MachinePublicKey | null>;
  public abstract findById(id: MachineId): Promise<Machine | null>;
  public abstract findByPublicKey(
    publicKey: MachinePublicKey,
  ): Promise<Machine | null>;
  public abstract findByOwner(ownerId: AccountId): Promise<Machine[]>;
}
