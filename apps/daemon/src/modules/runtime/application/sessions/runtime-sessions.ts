import { Injectable } from '@nestjs/common';
import {
  BehaviorSubject,
  distinctUntilChanged,
  map,
  type Observable,
} from 'rxjs';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeUpdatingException } from '../exceptions/index.js';
import {
  RuntimeLocks,
  type RuntimeLock,
  type RuntimeSession,
} from '../ports/index.js';

import { GuardedSession } from './guarded-session.js';

/** Открытые сессии этого процесса. */
@Injectable()
export class RuntimeSessions {
  private readonly sessions = new Set<GuardedSession>();
  private readonly workCount = new BehaviorSubject(0);
  private readonly runCount = new BehaviorSubject(0);
  private isPaused = false;

  constructor(private readonly locks: RuntimeLocks) {}

  /** Открывается ли сейчас сессия и работает ли хоть один агент. */
  public get isWorking(): Observable<boolean> {
    return this.workCount.pipe(
      map((count) => count > 0),
      distinctUntilChanged(),
    );
  }

  /**
   * Делает ли агент что-то прямо сейчас. Ожидание ответа и работа в фоне сюда не
   * входят.
   */
  public get isRunning(): Observable<boolean> {
    return this.runCount.pipe(
      map((count) => count > 0),
      distinctUntilChanged(),
    );
  }

  /**
   * Murr сейчас перезапустят: новую работу и обновления runtime не начинает.
   * Начатое не трогает.
   */
  public pause(isPaused: boolean): void {
    this.isPaused = isPaused;
  }

  /** Можно ли сейчас начать работу. */
  public canWork(kind: RuntimeKind): boolean {
    const lock = this.lockForWork(kind);
    lock?.release();
    return !!lock;
  }

  /** Не открывает, пока runtime обновляется, и не даёт обновлять его самому. */
  public async open(
    kind: RuntimeKind,
    openSession: () => Promise<RuntimeSession>,
  ): Promise<RuntimeSession> {
    const lock = this.lockForWork(kind);
    if (!lock) throw new RuntimeUpdatingException(kind);

    this.countRun(true);
    try {
      const session = new GuardedSession(
        kind,
        await openSession(),
        () => this.lockForWork(kind),
        lock,
        (ended) => this.sessions.delete(ended),
        (isRunning) => this.countRun(isRunning),
      );
      this.sessions.add(session);
      return session;
    } catch (error) {
      lock.release();
      throw error;
    } finally {
      this.countRun(false);
    }
  }

  /** `null`, если на runtime работают или сейчас перезапустят сам Murr. */
  public lockForUpdate(kind: RuntimeKind): RuntimeLock | null {
    return this.isPaused ? null : this.locks.lockForUpdate(kind);
  }

  /**
   * Вызывайте под `lockForUpdate()`: тогда работающих среди них нет. Свободная
   * сессия держит старую версию CLI, а обновление может удалить её файлы.
   */
  public async closeIdle(kind: RuntimeKind): Promise<void> {
    const idle = [...this.sessions].filter((session) => session.kind === kind);
    await Promise.allSettled(idle.map((session) => session.closeForUpdate()));
  }

  private countRun(isRunning: boolean): void {
    this.runCount.next(this.runCount.value + (isRunning ? 1 : -1));
  }

  private lockForWork(kind: RuntimeKind): RuntimeLock | null {
    if (this.isPaused) return null;
    const lock = this.locks.lockForWork(kind);
    if (!lock) return null;

    this.workCount.next(this.workCount.value + 1);
    return {
      release: () => {
        lock.release();
        this.workCount.next(this.workCount.value - 1);
      },
    };
  }
}
