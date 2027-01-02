import { Injectable, Logger } from '@nestjs/common';

import type { AccountId } from '../../../../shared/kernel/index.js';
import {
  FindMachineUseCase,
  FindOwnerMachinesUseCase,
  MachineLinksChannel,
  type MachineId,
} from '../../../machines/index.js';
import { DeviceRepository } from '../ports/index.js';

/** Сообщает машинам, каким устройствам можно подключаться, а каким уже нет. */
@Injectable()
export class SyncMachineDevicesUseCase {
  private readonly logger = new Logger(SyncMachineDevicesUseCase.name);
  private readonly latest = new Map<string, Promise<void>>();

  constructor(
    private readonly devices: DeviceRepository,
    private readonly findMachine: FindMachineUseCase,
    private readonly findOwnerMachines: FindOwnerMachinesUseCase,
    private readonly channel: MachineLinksChannel,
  ) {}

  /**
   * Ошибок не бросает: устройство уже сохранено, а машина получит список при
   * следующем изменении или подключении.
   */
  public async execute(accountId: AccountId): Promise<void> {
    try {
      const machineIds = await this.findOwnerMachines.execute(accountId);
      await Promise.all(machineIds.map((id) => this.syncMachine(id)));
    } catch (error) {
      this.logger.error(error);
    }
  }

  /** По очереди: иначе старый список мог бы прийти после нового. */
  public async syncMachine(id: MachineId): Promise<void> {
    const previous = this.latest.get(id.value) ?? Promise.resolve();
    const current = previous.then(() =>
      this.send(id).catch((error: unknown) => this.logger.error(error)),
    );
    this.latest.set(id.value, current);
    await current;
    if (this.latest.get(id.value) === current) this.latest.delete(id.value);
  }

  private async send(id: MachineId): Promise<void> {
    const machine = await this.findMachine.execute(id);
    if (!machine) return;

    const devices = await this.devices.findByOwner(machine.ownerId);
    this.channel.sendDevices(id, {
      publicKeys: devices
        .filter(({ isRevoked }) => !isRevoked)
        .map(({ publicKey }) => publicKey.value),
      revokedDeviceIds: devices
        .filter(({ isRevoked }) => isRevoked)
        .map((device) => device.id),
    });
  }
}
