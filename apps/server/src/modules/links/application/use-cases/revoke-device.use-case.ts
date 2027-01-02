import { Injectable } from '@nestjs/common';

import { UnitOfWork, type AccountId } from '../../../../shared/kernel/index.js';
import { EndSessionUseCase } from '../../../identity/index.js';
import { DeviceRepository } from '../ports/index.js';

import { SyncMachineDevicesUseCase } from './sync-machine-devices.use-case.js';

@Injectable()
export class RevokeDeviceUseCase {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly unitOfWork: UnitOfWork,
    private readonly endSession: EndSessionUseCase,
    private readonly syncMachineDevices: SyncMachineDevicesUseCase,
  ) {}

  /**
   * Вместе со входом: иначе устройство создало бы новый ключ без пароля. Машины в
   * сети сразу закрывают связь с ним, остальные — когда подключатся.
   */
  public async execute(accountId: AccountId, deviceId: string): Promise<void> {
    const device = await this.devices.findById(deviceId);
    if (!device?.isOwnedBy(accountId) || device.isRevoked) return;

    if (device.sessionId)
      await this.endSession.execute(accountId, device.sessionId);
    await this.revoke(accountId, deviceId);
    await this.syncMachineDevices.execute(accountId);
  }

  /** Вместе со входом отзывается и устройство, но вход у него есть не всегда. */
  private async revoke(accountId: AccountId, deviceId: string): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.devices.lockByOwner(accountId);
      const device = await this.devices.findById(deviceId);
      if (device && !device.isRevoked) await this.devices.save(device.revoke());
    });
  }
}
