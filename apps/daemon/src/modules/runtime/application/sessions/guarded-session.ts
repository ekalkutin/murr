import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import type { QuestionAnswerDto } from '@murr/contracts/daemon/chats';
import type { PermissionMode } from '@murr/contracts/server/agents';
import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeUpdatingException } from '../exceptions/index.js';
import {
  RuntimeSession,
  RuntimeSessionEventType,
  type RuntimeLock,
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
  /** Одобрения и вопросы, на которые ещё не ответили. */
  private readonly requests = new Set<string>();
  private messagesInTransit = 0;
  private isRunning = false;
  /** Run идёт, но без ответа пользователя не продолжится. */
  private isWaiting = false;
  private isCountedAsRunning = false;
  private runStartTimer?: NodeJS.Timeout;
  private runExpectedUntil = 0;
  private followUpWaitsLeft = 0;
  /** Фоновая работа, `null` — её время вышло. */
  private readonly background = new Map<string, NodeJS.Timeout | null>();
  private isEnded = false;
  private hasWarnedAboutUpdate = false;

  /** Принимает блокировку, под которой сессию открывали. */
  constructor(
    public readonly kind: RuntimeKind,
    private readonly session: RuntimeSession,
    private readonly lockForWork: () => RuntimeLock | null,
    private lock: RuntimeLock | null,
    private readonly onEnd: (session: GuardedSession) => void,
    private readonly onRunning: (isRunning: boolean) => void,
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
    this.countRunning();
  }

  public override get id(): string {
    return this.session.id;
  }

  public override async send(text: string): Promise<void> {
    this.lock ??= this.isEnded ? null : this.lockForWork();
    if (!this.lock) throw new RuntimeUpdatingException(this.kind);

    this.messagesInTransit += 1;
    this.countRunning();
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

  public override answerQuestions(
    formId: string,
    answers: readonly QuestionAnswerDto[] | null,
  ): void {
    this.session.answerQuestions(formId, answers);
  }

  public override setPermissionMode(mode: PermissionMode): Promise<void> {
    return this.session.setPermissionMode(mode);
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
        this.isWaiting = false;
        this.stopExpectingRun();
        break;
      case RuntimeSessionEventType.RunWaiting:
        this.isWaiting = true;
        break;
      case RuntimeSessionEventType.RunResumed:
        this.isWaiting = false;
        break;
      case RuntimeSessionEventType.RunFinished:
        this.isRunning = false;
        this.isWaiting = false;
        this.expectFollowUp();
        break;
      case RuntimeSessionEventType.ApprovalRequested:
        this.requests.add(event.approval.id);
        break;
      case RuntimeSessionEventType.ApprovalClosed:
        this.requests.delete(event.approvalId);
        break;
      case RuntimeSessionEventType.QuestionsAsked:
        this.requests.add(event.formId);
        break;
      case RuntimeSessionEventType.QuestionsClosed:
        this.requests.delete(event.formId);
        break;
      case RuntimeSessionEventType.BackgroundWork:
        this.trackBackground(event.workIds);
        break;
      default:
        return;
    }
    this.updateLock();
  }

  /** Срок у каждой работы свой: новая не должна пропасть из-за давней. */
  private trackBackground(workIds: readonly string[]): void {
    const ended = [...this.background.keys()].filter(
      (id) => !workIds.includes(id),
    );
    for (const id of ended) {
      clearTimeout(this.background.get(id) ?? undefined);
      this.background.delete(id);
    }
    for (const id of workIds)
      if (!this.background.has(id))
        this.background.set(
          id,
          this.startTimer(BACKGROUND_WORK_LIMIT_MS, () => {
            this.background.set(id, null);
            this.updateLock();
          }),
        );
    if (!ended.length) return;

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
        this.requests.size > 0 ||
        [...this.background.values()].some((timer) => timer !== null) ||
        !!this.runStartTimer)
    );
  }

  private countRunning(): void {
    const isRunning =
      !this.isEnded &&
      ((this.isRunning && !this.isWaiting) ||
        this.messagesInTransit > 0 ||
        !!this.runStartTimer);
    if (isRunning === this.isCountedAsRunning) return;

    this.isCountedAsRunning = isRunning;
    this.onRunning(isRunning);
  }

  /** Run может начаться и без сообщения, например после фоновой работы. */
  private updateLock(): void {
    this.countRunning();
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
      const lock = this.lockForWork();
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
    for (const timer of this.background.values())
      clearTimeout(timer ?? undefined);
    this.updateLock();
    this.onEnd(this);
  }
}
