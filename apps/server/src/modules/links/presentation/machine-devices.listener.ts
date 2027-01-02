import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Subscription } from 'rxjs';

import { MachineLinksChannel } from '../../machines/index.js';
import { SyncMachineDevicesUseCase } from '../application/use-cases/index.js';

@Injectable()
export class MachineDevicesListener implements OnModuleInit, OnModuleDestroy {
  private readonly subscription = new Subscription();

  constructor(
    private readonly channel: MachineLinksChannel,
    private readonly syncMachineDevices: SyncMachineDevicesUseCase,
  ) {}

  public onModuleInit(): void {
    this.subscription.add(
      this.channel.connected.subscribe(
        (machineId) => void this.syncMachineDevices.syncMachine(machineId),
      ),
    );
  }

  public onModuleDestroy(): void {
    this.subscription.unsubscribe();
  }
}
