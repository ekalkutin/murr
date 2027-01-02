import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  RuntimeStatus,
  RuntimeUpdateStatus,
  type RuntimeKind,
} from '@murr/contracts/server/machines';

import { RUNTIME_UPDATERS, type RuntimeUpdater } from '../ports/index.js';

import { WatchRuntimesUseCase } from './watch-runtimes.use-case.js';

/** С таким статусом runtime остаётся, только если обновление не помогло. */
const UNUSABLE_STATUSES: RuntimeStatus[] = [
  RuntimeStatus.NotInstalled,
  RuntimeStatus.Outdated,
  RuntimeStatus.Failed,
];

@Injectable()
export class UpdateRuntimeUseCase {
  private readonly logger = new Logger('Runtime');

  constructor(
    @Inject(RUNTIME_UPDATERS)
    private readonly updaters: RuntimeUpdater[],
    private readonly watchRuntimes: WatchRuntimesUseCase,
  ) {}

  /** Ошибок не бросает: о неудаче сообщает статус обновления. */
  public async execute(kind: RuntimeKind): Promise<void> {
    const { Updating, Failed } = RuntimeUpdateStatus;
    if (this.watchRuntimes.updateStatusOf(kind) === Updating) return;

    this.logger.log(`Updating ${kind}`);
    this.watchRuntimes.setUpdateStatus(kind, Updating);
    try {
      const version = await this.update(kind);
      this.logger.log(`${kind} is at ${version}`);
      this.watchRuntimes.setUpdateStatus(kind, null);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Could not update ${kind}: ${reason}`);
      this.watchRuntimes.setUpdateStatus(kind, Failed);
    }
  }

  /** Возвращает версию, которая теперь на машине. */
  private async update(kind: RuntimeKind): Promise<string | null> {
    const updater = this.updaters.find((known) => known.kind === kind);
    if (!updater) throw new Error(`Nothing can update ${kind}`);
    await updater.update();

    const runtimes = await this.watchRuntimes.check();
    const runtime = runtimes.find((known) => known.kind === kind);
    if (!runtime || UNUSABLE_STATUSES.includes(runtime.status))
      throw new Error(`it is still ${runtime?.status}`);

    if (runtime.availableVersion)
      this.watchRuntimes.markUnreachable(kind, runtime.availableVersion);

    return runtime.version;
  }
}
