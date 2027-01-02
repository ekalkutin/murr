import { Injectable } from '@nestjs/common';

import type {
  AuthorizedDeviceDto,
  AuthorizeDeviceDto,
} from '@murr/contracts/server/links';

import { UnitOfWork, type AccountId } from '../../../../shared/kernel/index.js';
import { Device } from '../../domain/entities/index.js';
import { DevicePublicKey } from '../../domain/value-objects/index.js';
import { DeviceRevoked } from '../exceptions/index.js';
import { DeviceRepository } from '../ports/index.js';

import { SyncMachineDevicesUseCase } from './sync-machine-devices.use-case.js';

/** Ключи браузеров, которые потеряли хранилище, иначе копились бы вечно. */
const DEVICES_LIMIT = 20;

/** Новому устройству достаточно входа в аккаунт, отдельно его не подтверждают. */
@Injectable()
export class AuthorizeDeviceUseCase {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly unitOfWork: UnitOfWork,
    private readonly syncMachineDevices: SyncMachineDevicesUseCase,
  ) {}

  /** Отвечает, когда машины в сети уже получили ключ. */
  public async execute(
    accountId: AccountId,
    dto: AuthorizeDeviceDto,
  ): Promise<AuthorizedDeviceDto> {
    const publicKey = new DevicePublicKey(dto.publicKey);

    await this.unitOfWork.run(async () => {
      await this.devices.lockByOwner(accountId);
      const known = await this.devices.findById(publicKey.deviceId);
      if (known && (known.isRevoked || !known.isOwnedBy(accountId)))
        throw new DeviceRevoked();

      await this.devices.save(
        known?.markSeen() ?? Device.authorize(accountId, publicKey),
      );
      const active = (await this.devices.findByOwner(accountId)).filter(
        ({ isRevoked }) => !isRevoked,
      );
      for (const device of active.slice(DEVICES_LIMIT))
        await this.devices.save(device.revoke());
    });
    await this.syncMachineDevices.execute(accountId);

    return { deviceId: publicKey.deviceId };
  }
}
