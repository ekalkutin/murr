import { Injectable, Logger } from '@nestjs/common';
import { fromEvent, lastValueFrom, takeUntil } from 'rxjs';

import type { Machine } from '../../domain/entities/index.js';
import { MachineNotPaired, MachineUnpaired } from '../exceptions/index.js';
import { DaemonLock, PairingStore, ServerConnection } from '../ports/index.js';

@Injectable()
export class KeepMachineOnlineUseCase {
  private readonly logger = new Logger('Daemon');

  constructor(
    private readonly pairingStore: PairingStore,
    private readonly lock: DaemonLock,
    private readonly server: ServerConnection,
  ) {}

  public async execute(stop: AbortSignal): Promise<void> {
    const machine = await this.pairingStore.load();
    if (!machine) throw new MachineNotPaired();

    await this.lock.acquire();
    try {
      if (!stop.aborted) await this.stayConnected(machine, stop);
    } catch (error) {
      if (!(error instanceof MachineUnpaired)) throw error;

      await this.pairingStore.delete(machine);
      this.logger.warn('This machine was unpaired. Pair it again to use.');
    } finally {
      await this.lock.release();
    }
  }

  private async stayConnected(
    machine: Machine,
    stop: AbortSignal,
  ): Promise<void> {
    const connection = this.server
      .connect(machine)
      .pipe(takeUntil(fromEvent(stop, 'abort')));

    await lastValueFrom(connection, { defaultValue: undefined });
  }
}
