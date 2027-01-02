import type { AccountId } from '../../../../shared/kernel/index.js';
import type { Device } from '../../domain/entities/index.js';

export abstract class DeviceRepository {
  /** До конца транзакции устройства аккаунта меняет только она. */
  public abstract lockByOwner(ownerId: AccountId): Promise<void>;
  public abstract save(device: Device): Promise<void>;
  public abstract findById(id: string): Promise<Device | null>;
  /** Вместе с отозванными. Первым идёт то, которое видели последним. */
  public abstract findByOwner(ownerId: AccountId): Promise<Device[]>;
}
