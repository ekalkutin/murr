import type { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import type { Device } from '../../domain/entities/index.js';

export abstract class DeviceRepository {
  /** До конца транзакции устройства аккаунта меняет только она. */
  public abstract lockByOwner(ownerId: AccountId): Promise<void>;
  public abstract save(device: Device): Promise<void>;
  public abstract findById(id: string): Promise<Device | null>;
  /** Первым идёт то, которое видели последним. */
  public abstract findActive(ownerId: AccountId): Promise<Device[]>;
  /** Первым идёт отозванный последним. */
  public abstract findRevokedIds(ownerId: AccountId): Promise<string[]>;
  public abstract revokeAll(ownerId: AccountId): Promise<void>;
  public abstract revokeBySession(sessionId: SessionId): Promise<void>;
  public abstract delete(ids: readonly string[]): Promise<void>;
}
