import { Injectable } from '@nestjs/common';

import {
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';
import { DeviceNotFound } from '../exceptions/index.js';
import { DeviceRepository } from '../ports/index.js';

/**
 * Проверяет, что ключ принадлежит этому входу, и запоминает, что устройством
 * пользуются: при избытке вытесняем забытые.
 */
@Injectable()
export class UseDeviceUseCase {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
    deviceId: string,
  ): Promise<void> {
    const device = await this.find(accountId, sessionId, deviceId);
    if (!device.isSeenLongAgo) return;

    await this.unitOfWork.run(async () => {
      await this.devices.lockByOwner(accountId);
      const current = await this.find(accountId, sessionId, deviceId);
      await this.devices.save(current.markSeenIn(sessionId));
    });
  }

  private async find(
    accountId: AccountId,
    sessionId: SessionId,
    deviceId: string,
  ) {
    const device = await this.devices.findById(deviceId);
    if (
      !device?.isOwnedBy(accountId) ||
      !device.belongsTo(sessionId) ||
      device.isRevoked
    )
      throw new DeviceNotFound();
    return device;
  }
}
