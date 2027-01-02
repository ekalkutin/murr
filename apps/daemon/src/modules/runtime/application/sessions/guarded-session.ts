import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeUpdatingException } from '../exceptions/index.js';
import {
  RuntimeSession,
  RuntimeSessionEventType,
  type RuntimeLock,
  type RuntimeLocks,
  type RuntimeSessionEvent,
} from '../ports/index.js';

/** Runtime принимает сообщение раньше, чем сообщает о начале run. */
const RUN_START_TIMEOUT_MS = 10_000;
/**
 * Закончив фоновую работу, агент сам начинает run, чтобы о ней рассказать.
 * Claude сообщает о нём только с первым байтом ответа API.
 */
const FOLLOW_UP_TIMEOUT_MS = 60_000;
/** Если задачи закончились почти вместе, о второй агент расскажет отдельно. */
const FOLLOW_UP_WAITS = 2;
/** Фоном может работать и dev-сервер, который сам не закончит. */
const BACKGROUND_WORK_LIMIT_MS = 4 * 60 * 60_000;

/** Сессия, которая не даёт обновить свой runtime, пока агент работает. */
export class GuardedSession extends RuntimeSession {
  public override readonly events = new Subject<RuntimeSessionEvent>();
  private readonly logger = new Logger('Runtime');
  private readonly approvals = new Set<string>();
  private messagesInTransit = 0;
  private isRunning = false;
  private runStartTimer?: NodeJS.Timeout;
  private runExpectedUntil = 0;
  private followUpWaitsLeft = 0;
  private backgroundTimer?: NodeJS.Timeout;
  private hasBackgroundWork = false;
  private isEnded = false;
  private hasWarnedAboutUpdate = false;

  /** Принимает блокировку, под которой сессию открывали. */
  constructor(
    public readonly kind: RuntimeKind,
    private readonly session: RuntimeSession,
    private readonly locks: RuntimeLocks,
    private lock: RuntimeLock | null,
    private readonly onEnd: (session: GuardedSession) => void,
  ) {
    super();
    session.events.subscribe({
      next: (event) => {
        this.track(event);
        this.events.next(event);
      },
      error: (error) => {
        this.end();
        this.events.error(error);
      },
      complete: () => {
        this.end();
        this.events.complete();
      },
    });
    // Сессию открывают, чтобы сразу отправить сообщение.
    this.expectRun(RUN_START_TIMEOUT_MS);
  }

  public override get id(): string {
    return this.session.id;
  }

  public override async send(text: string): Promise<void> {
    this.lock ??= this.locks.lockForWork(this.kind);
    if (!this.lock) throw new RuntimeUpdatingException(this.kind);

    this.messagesInTransit += 1;
    try {
      await this.session.send(text);
      this.expectRun(RUN_START_TIMEOUT_MS);
    } finally {
      this.messagesInTransit -= 1;
      this.updateLock();
    }
  }

  public override stop(): Promise<void> {
    return this.session.stop();
  }

  public override answerApproval(approvalId: string, optionId: string): void {
    this.session.answerApproval(approvalId, optionId);
  }

  public override close(): Promise<void> {
    return this.session.close();
  }

  /** Сразу сообщает, что сессии больше нет: иначе в неё успели бы написать. */
  public async closeForUpdate(): Promise<void> {
    this.end();
    this.events.complete();
    await this.session.close();
  }

  private track(event: RuntimeSessionEvent): void {
    switch (event.type) {
      case RuntimeSessionEventType.RunStarted:
        this.isRunning = true;
        this.stopExpectingRun();
        break;
      case RuntimeSessionEventType.RunFinished:
        this.isRunning = false;
        this.expectFollowUp();
        break;
      case RuntimeSessionEventType.ApprovalRequested:
        this.approvals.add(event.approval.id);
        break;
      case RuntimeSessionEventType.ApprovalClosed:
        this.approvals.delete(event.approvalId);
        break;
      case RuntimeSessionEventType.BackgroundWork:
        this.trackBackground(event.isActive);
        break;
      default:
        return;
    }
    this.updateLock();
  }

  private trackBackground(isActive: boolean): void {
    if (isActive === !!this.backgroundTimer) return;

    clearTimeout(this.backgroundTimer);
    this.hasBackgroundWork = isActive;
    // Сработавший таймер не убираем: работа та же, и её время вышло.
    this.backgroundTimer = isActive
      ? this.startTimer(BACKGROUND_WORK_LIMIT_MS, () => {
          this.hasBackgroundWork = false;
          this.updateLock();
        })
      : undefined;
    if (isActive) return;

    this.followUpWaitsLeft = FOLLOW_UP_WAITS;
    this.expectFollowUp();
  }

  private expectFollowUp(): void {
    if (this.isRunning || this.followUpWaitsLeft === 0) return;

    this.followUpWaitsLeft -= 1;
    this.expectRun(FOLLOW_UP_TIMEOUT_MS);
  }

  private expectRun(timeoutMs: number): void {
    const until = Date.now() + timeoutMs;
    if (this.isRunning || this.isEnded || until < this.runExpectedUntil) return;

    this.stopExpectingRun();
    this.runExpectedUntil = until;
    this.runStartTimer = this.startTimer(timeoutMs, () => {
      this.stopExpectingRun();
      this.followUpWaitsLeft = 0;
      this.updateLock();
    });
  }

  private stopExpectingRun(): void {
    clearTimeout(this.runStartTimer);
    this.runStartTimer = undefined;
    this.runExpectedUntil = 0;
  }

  private startTimer(delayMs: number, onEnd: () => void): NodeJS.Timeout {
    return setTimeout(onEnd, delayMs).unref();
  }

  private get isWorking(): boolean {
    return (
      !this.isEnded &&
      (this.isRunning ||
        this.messagesInTransit > 0 ||
        this.approvals.size > 0 ||
        this.hasBackgroundWork ||
        !!this.runStartTimer)
    );
  }

  /** Run может начаться и без сообщения, например после фоновой работы. */
  private updateLock(): void {
    if (this.isWorking) {
      this.lock ??= this.tryLock();
      return;
    }
    this.lock?.release();
    this.lock = null;
    this.hasWarnedAboutUpdate = false;
  }

  /** Run уже идёт, и ошибка здесь только уронила бы daemon. */
  private tryLock(): RuntimeLock | null {
    try {
      const lock = this.locks.lockForWork(this.kind);
      if (!lock) this.warnAboutUpdate('it is already running');
      return lock;
    } catch (error) {
      this.warnAboutUpdate(
        error instanceof Error ? error.message : String(error),
      );
      return null;
    }
  }

  private warnAboutUpdate(reason: string): void {
    if (this.hasWarnedAboutUpdate) return;

    this.hasWarnedAboutUpdate = true;
    this.logger.warn(
      `An update of ${this.kind} may interrupt its agent: ${reason}`,
    );
  }

  private end(): void {
    if (this.isEnded) return;

    this.isEnded = true;
    this.stopExpectingRun();
    clearTimeout(this.backgroundTimer);
    this.updateLock();
    this.onEnd(this);
  }
}
