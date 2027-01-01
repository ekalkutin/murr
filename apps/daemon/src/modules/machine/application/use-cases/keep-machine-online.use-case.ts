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
    let machine = await this.pairingStore.load();
    if (!machine) throw new MachineNotPaired();

    await this.lock.acquire();
    try {
      while (machine && !stop.aborted)
        machine = await this.runUntilUnpaired(machine, stop);
    } finally {
      await this.lock.release();
    }
  }

  /** Возвращает машину, которой заменили отвязанную, если она есть. */
  private async runUntilUnpaired(
    machine: Machine,
    stop: AbortSignal,
  ): Promise<Machine | null> {
    try {
      await this.stayConnected(machine, stop);
      return null;
    } catch (error) {
      if (!(error instanceof MachineUnpaired)) throw error;
    }

    await this.pairingStore.delete(machine);
    const replacement = await this.pairingStore.load();
    if (!replacement)
      this.logger.warn('This machine was unpaired. Pair it again to use.');
    return replacement;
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
