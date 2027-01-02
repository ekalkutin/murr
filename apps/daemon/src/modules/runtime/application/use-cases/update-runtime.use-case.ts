import { Inject, Injectable, Logger } from '@nestjs/common';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeStates } from '../../domain/entities/index.js';
import { RUNTIME_UPDATERS, type RuntimeUpdater } from '../ports/index.js';

import { WatchRuntimesUseCase } from './watch-runtimes.use-case.js';

@Injectable()
export class UpdateRuntimeUseCase {
  private readonly logger = new Logger('Runtime');

  constructor(
    @Inject(RUNTIME_UPDATERS)
    private readonly updaters: RuntimeUpdater[],
    private readonly watchRuntimes: WatchRuntimesUseCase,
    private readonly states: RuntimeStates,
  ) {}

  /** Ошибок не бросает: о неудаче сообщает статус обновления. */
  public async execute(kind: RuntimeKind): Promise<void> {
    if (!this.states.startUpdate(kind)) return;

    this.logger.log(`Updating ${kind}`);
    try {
      await this.update(kind);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Could not update ${kind}: ${reason}`);
      this.states.failUpdate(kind);
      return;
    }

    const detected = await this.watchRuntimes.detect();
    const runtime = detected.find((known) => known.kind === kind);
    if (this.states.finishUpdate(kind, detected))
      this.logger.log(`${kind} is at ${runtime?.version}`);
    else
      this.logger.warn(
        `Could not update ${kind}: it is still ${runtime?.status}`,
      );
  }

  private async update(kind: RuntimeKind): Promise<void> {
    const updater = this.updaters.find((known) => known.kind === kind);
    if (!updater) throw new Error(`Nothing can update ${kind}`);

    await updater.update();
  }
}
