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
  /** Обновления, которые ещё ждут агентов. */
  private readonly waiting = new Map<RuntimeKind, AbortController>();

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

  /** Начатое обновление не трогает: прерванное оно оставило бы CLI сломанным. */
  public cancel(kind: RuntimeKind): void {
    const cancellation = this.waiting.get(kind);
    if (!cancellation) return;

    this.waiting.delete(kind);
    cancellation.abort();
    this.states.cancelUpdate(kind);
    this.logger.log(`The update of ${kind} was cancelled`);
  }

  private async update(kind: RuntimeKind): Promise<void> {
    let lock: RuntimeLock | null = null;
    try {
      lock = await this.lockWhenIdle(kind);
      if (!lock) return;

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

  /**
   * Статус меняет сразу, до первого `await`: иначе обновлений стало бы два.
   * Возвращает `null`, если ожидание отменили.
   */
  private async lockWhenIdle(kind: RuntimeKind): Promise<RuntimeLock | null> {
    const cancellation = new AbortController();
    let lock = this.locks.lockForUpdate(kind);
    if (!lock) {
      this.logger.log(`${kind} will be updated when its agents finish`);
      this.states.postponeUpdate(kind);
      this.waiting.set(kind, cancellation);
    }
    while (!lock) {
      await wait(WORK_CHECK_INTERVAL_MS, undefined, {
        signal: AbortSignal.any([this.stopping.signal, cancellation.signal]),
      }).catch((error: unknown) => {
        if (!cancellation.signal.aborted) throw error;
      });
      if (cancellation.signal.aborted) return null;
      lock = this.locks.lockForUpdate(kind);
    }
    this.waiting.delete(kind);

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
