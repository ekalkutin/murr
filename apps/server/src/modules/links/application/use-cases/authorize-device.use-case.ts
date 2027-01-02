import { Injectable } from '@nestjs/common';

import type {
  AuthorizedDeviceDto,
  AuthorizeDeviceDto,
} from '@murr/contracts/server/links';

import {
  TokenBuckets,
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';
import { CheckSessionUseCase } from '../../../identity/index.js';
import { Device } from '../../domain/entities/index.js';
import { DevicePublicKey } from '../../domain/value-objects/index.js';
import { DeviceRevoked, TooManyDevices } from '../exceptions/index.js';
import { DeviceRepository } from '../ports/index.js';

import { RevokeDeviceUseCase } from './revoke-device.use-case.js';
import { SyncMachineDevicesUseCase } from './sync-machine-devices.use-case.js';

/** Забытые устройства иначе копились бы вечно. */
const DEVICES_LIMIT = 20;
/**
 * Остальные отозванные можно забыть: машина пускает только тех, кого назвал
 * сервер, а он без действующего входа никого не назовёт.
 */
const REVOKED_LIMIT = 1000;

/** Новому устройству достаточно входа в аккаунт, отдельно его не подтверждают. */
@Injectable()
export class AuthorizeDeviceUseCase {
  private readonly bySession = new TokenBuckets({
    capacity: 10,
    refillMs: 6_000,
  });
  private readonly byAccount = new TokenBuckets({
    capacity: 60,
    refillMs: 2_000,
  });

  constructor(
    private readonly devices: DeviceRepository,
    private readonly unitOfWork: UnitOfWork,
    private readonly checkSession: CheckSessionUseCase,
    private readonly revokeDevice: RevokeDeviceUseCase,
    private readonly syncMachineDevices: SyncMachineDevicesUseCase,
  ) {}

  /** Отвечает, когда машины в сети уже получили ключ. */
  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
    dto: AuthorizeDeviceDto,
  ): Promise<AuthorizedDeviceDto> {
    const isTooOften =
      this.bySession.take(sessionId.value) > 0 ||
      this.byAccount.take(accountId.value) > 0;
    if (isTooOften) throw new TooManyDevices();

    const publicKey = new DevicePublicKey(dto.publicKey);
    const forgotten = await this.unitOfWork.run(async () => {
      await this.devices.lockByOwner(accountId);
      // Вход мог закончиться, пока ждали очереди.
      await this.checkSession.execute(accountId, sessionId);

      const known = await this.devices.findById(publicKey.deviceId);
      if (known && (known.isRevoked || !known.isOwnedBy(accountId)))
        throw new DeviceRevoked();

      const device =
        known?.markSeenIn(sessionId) ??
        Device.authorize(accountId, publicKey, sessionId);
      await this.revokePrevious(device, sessionId);
      await this.devices.save(device);
      return (await this.devices.findActive(accountId)).slice(DEVICES_LIMIT);
    });

    for (const { id } of forgotten)
      await this.revokeDevice.execute(accountId, id);
    await this.syncMachineDevices.execute(accountId);

    return { deviceId: publicKey.deviceId };
  }

  /** Браузер потерял хранилище и создал новый ключ. */
  private async revokePrevious(
    current: Device,
    sessionId: SessionId,
  ): Promise<void> {
    const active = await this.devices.findActive(current.ownerId);
    for (const device of active)
      if (device.belongsTo(sessionId) && device.id !== current.id)
        await this.devices.save(device.revoke());

    const revokedIds = await this.devices.findRevokedIds(current.ownerId);
    const excess = revokedIds.slice(REVOKED_LIMIT);
    if (excess.length) await this.devices.delete(excess);
  }
}
