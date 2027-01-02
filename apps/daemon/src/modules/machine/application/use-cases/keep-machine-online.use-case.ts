import { Injectable, Logger } from '@nestjs/common';
import { fromEvent, lastValueFrom, takeUntil } from 'rxjs';

import {
  UpdateRuntimeUseCase,
  WatchRuntimesUseCase,
} from '../../../runtime/index.js';
import { KeepMurrUpdatedUseCase } from '../../../update/index.js';
import type { Machine } from '../../domain/entities/index.js';
import {
  MachineConnectedElsewhere,
  MachineNotPaired,
  MachineUnpaired,
} from '../exceptions/index.js';
import { DaemonLock, PairingStore, ServerConnection } from '../ports/index.js';

@Injectable()
export class KeepMachineOnlineUseCase {
  private readonly logger = new Logger('Daemon');

  constructor(
    private readonly pairingStore: PairingStore,
    private readonly lock: DaemonLock,
    private readonly server: ServerConnection,
    private readonly updates: KeepMurrUpdatedUseCase,
    private readonly watchRuntimes: WatchRuntimesUseCase,
    private readonly updateRuntime: UpdateRuntimeUseCase,
  ) {}

  public async execute(stop: AbortSignal): Promise<void> {
    let machine = await this.pairingStore.load();
    if (!machine) throw new MachineNotPaired();

    await this.lock.acquire();
    const background = this.updates.start(this.updateRuntime.isUpdating);
    background.add(this.watchRuntimes.start());
    try {
      while (machine && !stop.aborted)
        machine = await this.runUntilReplaced(machine, stop);
    } finally {
      background.unsubscribe();
      await this.updateRuntime.stop();
      await this.lock.release();
    }
  }

  /** Возвращает машину, которую привязали вместо этой, если она есть. */
  private async runUntilReplaced(
    machine: Machine,
    stop: AbortSignal,
  ): Promise<Machine | null> {
    try {
      await this.stayConnected(machine, stop);
      return null;
    } catch (error) {
      if (error instanceof MachineUnpaired)
        await this.pairingStore.delete(machine);
      else if (!(error instanceof MachineConnectedElsewhere)) throw error;
    }

    const current = await this.pairingStore.load();
    if (!current) {
      this.logger.warn('This machine was unpaired. Pair it again to use.');
      return null;
    }
    // Не подключаемся снова: две копии вытесняли бы друг друга без конца.
    if (current.id === machine.id) {
      this.logger.warn(
        'Another computer is online with a copy of this pairing. To use both, run "murr pair <code> --replace" here.',
      );
      return null;
    }
    return current;
  }

  private async stayConnected(
    machine: Machine,
    stop: AbortSignal,
  ): Promise<void> {
    const connection = this.server
      .connect(machine, {
        updateStatus: this.updates.status,
        runtimes: this.watchRuntimes.runtimes,
        onUpdateRuntime: (kind) => void this.updateRuntime.execute(kind),
        onCancelRuntimeUpdate: (kind) => this.updateRuntime.cancel(kind),
        onUnsupportedProtocol: () => this.updates.checkNow(),
      })
      .pipe(takeUntil(fromEvent(stop, 'abort')));

    await lastValueFrom(connection, { defaultValue: undefined });
  }
}
