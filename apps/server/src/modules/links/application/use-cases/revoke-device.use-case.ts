import { Injectable } from '@nestjs/common';

import { UnitOfWork, type AccountId } from '../../../../shared/kernel/index.js';
import { DeviceRepository } from '../ports/index.js';

import { SyncMachineDevicesUseCase } from './sync-machine-devices.use-case.js';

@Injectable()
export class RevokeDeviceUseCase {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly unitOfWork: UnitOfWork,
    private readonly syncMachineDevices: SyncMachineDevicesUseCase,
  ) {}

  /** Машины в сети сразу закрывают связь с ним, остальные — когда подключатся. */
  public async execute(accountId: AccountId, deviceId: string): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.devices.lockByOwner(accountId);
      const device = await this.devices.findById(deviceId);
      if (device?.isOwnedBy(accountId) && !device.isRevoked)
        await this.devices.save(device.revoke());
    });
    await this.syncMachineDevices.execute(accountId);
  }
}
