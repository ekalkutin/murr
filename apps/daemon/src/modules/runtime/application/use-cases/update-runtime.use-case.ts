import { setTimeout as wait } from 'node:timers/promises';

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Observable } from 'rxjs';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeStates } from '../../domain/entities/index.js';
import {
  RUNTIME_UPDATERS,
  RuntimeLocks,
  type RuntimeLock,
  type RuntimeUpdater,
} from '../ports/index.js';
import { RuntimeSessions } from '../sessions/index.js';

import { WatchRuntimesUseCase } from './watch-runtimes.use-case.js';

/** Агент может работать и в другом процессе, поэтому проверяем сами. */
const WORK_CHECK_INTERVAL_MS = 1_000;

@Injectable()
export class UpdateRuntimeUseCase {
  private readonly logger = new Logger('Runtime');
  private readonly stopping = new AbortController();
  private readonly running = new Set<Promise<void>>();

  constructor(
    @Inject(RUNTIME_UPDATERS)
    private readonly updaters: RuntimeUpdater[],
    private readonly watchRuntimes: WatchRuntimesUseCase,
    private readonly states: RuntimeStates,
    private readonly locks: RuntimeLocks,
    private readonly sessions: RuntimeSessions,
  ) {}

  public get isUpdating(): Observable<boolean> {
    return this.states.isUpdating;
  }

  /**
   * Прерывает обновления и больше их не начинает. Ждёт их процессы: иначе
   * следующий daemon обновлял бы тот же runtime одновременно с ними.
   */
  public async stop(): Promise<void> {
    this.stopping.abort(new Error('Murr is stopping'));
    await Promise.allSettled(this.running);
  }

  /**
   * Ждёт, пока агенты этого runtime закончат работу. Ошибок не бросает: о
   * неудаче сообщает статус обновления.
   */
  public async execute(kind: RuntimeKind): Promise<void> {
    if (this.stopping.signal.aborted || this.states.isUpdateRequested(kind))
      return;

    const update = this.update(kind);
    this.running.add(update);
    await update.finally(() => this.running.delete(update));
  }

  private async update(kind: RuntimeKind): Promise<void> {
    let lock: RuntimeLock | undefined;
    try {
      lock = await this.lockWhenIdle(kind);
      await this.sessions.closeIdle(kind);
      this.stopping.signal.throwIfAborted();
      await this.runUpdater(kind);
      await this.checkResult(kind);
    } catch (error) {
      const { aborted, reason } = this.stopping.signal;
      const cause = aborted ? reason : error;
      this.logger.warn(
        `Could not update ${kind}: ${cause instanceof Error ? cause.message : cause}`,
      );
      this.states.failUpdate(kind);
    } finally {
      lock?.release();
    }
  }

  /** Статус меняет сразу, до первого `await`: иначе обновлений стало бы два. */
  private async lockWhenIdle(kind: RuntimeKind): Promise<RuntimeLock> {
    let lock = this.locks.lockForUpdate(kind);
    if (!lock) {
      this.logger.log(`${kind} will be updated when its agents finish`);
      this.states.postponeUpdate(kind);
    }
    while (!lock) {
      await wait(WORK_CHECK_INTERVAL_MS, undefined, {
        signal: this.stopping.signal,
      });
      lock = this.locks.lockForUpdate(kind);
    }

    this.logger.log(`Updating ${kind}`);
    this.states.startUpdate(kind);
    return lock;
  }

  private async runUpdater(kind: RuntimeKind): Promise<void> {
    const updater = this.updaters.find((known) => known.kind === kind);
    if (!updater) throw new Error(`Nothing can update ${kind}`);

    await updater.update(this.stopping.signal);
  }

  private async checkResult(kind: RuntimeKind): Promise<void> {
    const detected = await this.watchRuntimes.detect();
    const runtime = detected.find((known) => known.kind === kind);
    if (this.states.finishUpdate(kind, detected))
      this.logger.log(`${kind} is at ${runtime?.version}`);
    else
      this.logger.warn(
        `Could not update ${kind}: it is still ${runtime?.status}`,
      );
  }
}
