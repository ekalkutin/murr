import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Subscription } from 'rxjs';

import { SessionEndings } from '../../identity/index.js';
import { MachineLinksChannel } from '../../machines/index.js';
import {
  RevokeSessionDevicesUseCase,
  SyncMachineDevicesUseCase,
} from '../application/use-cases/index.js';

@Injectable()
export class MachineDevicesListener implements OnModuleInit, OnModuleDestroy {
  private readonly subscription = new Subscription();

  constructor(
    private readonly channel: MachineLinksChannel,
    private readonly sessionEndings: SessionEndings,
    private readonly revokeSessionDevices: RevokeSessionDevicesUseCase,
    private readonly syncMachineDevices: SyncMachineDevicesUseCase,
  ) {}

  public onModuleInit(): void {
    this.sessionEndings.listen({
      ending: (ending) => this.revokeSessionDevices.execute(ending),
      ended: ({ accountId }) => this.syncMachineDevices.execute(accountId),
    });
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
