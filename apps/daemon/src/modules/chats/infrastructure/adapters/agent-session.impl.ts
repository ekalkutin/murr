import { Logger } from '@nestjs/common';
import { Subject, Subscription, type Observable } from 'rxjs';

import {
  RunStatus,
  type QuestionAnswerDto,
} from '@murr/contracts/daemon/chats';
import { PermissionMode } from '@murr/contracts/server/agents';
import type { RuntimeKind } from '@murr/contracts/server/machines';

import {
  RunResult,
  RuntimeSessionEventType,
  RuntimeUpdatingException,
  type RuntimeSession,
  type RuntimeSessionEvent,
} from '../../../runtime/index.js';
import {
  AgentEventType,
  AgentSession,
  PermissionsTightened,
  RuntimeUpdating,
  type AgentEvent,
} from '../../application/ports/index.js';

type Options = Readonly<{
  runtimeKind: RuntimeKind;
  /** Уходит вместе с первым сообщением. */
  introduction: string;
  /** Режим, в котором сессию открыли. */
  permissionMode: PermissionMode;
  /** Нынешний режим и все следующие. */
  permissionModes: Observable<PermissionMode>;
  /** Не считая режима прав: он меняется без новой сессии. */
  hasNewSettings: () => boolean;
  /** Папку, с которой сессию открыли, у агента забрали. */
  hasLostFolder: () => boolean;
}>;

/** Сессия runtime на языке чатов. */
export class AgentSessionImpl extends AgentSession {
  public override readonly events = new Subject<AgentEvent>();
  private readonly logger = new Logger('Chats');
  private readonly modeChanges = new Subscription();
  private permissionMode: PermissionMode;
  /** Пока новый режим не начал действовать, сообщения ждут. */
  private modeChanged: Promise<void> = Promise.resolve();
  private introduction: string | null;
  private isRunning = false;
  private hasBackgroundWork = false;
  private changedAt = Date.now();

  constructor(
    private readonly session: RuntimeSession,
    private readonly options: Options,
  ) {
    super();
    this.introduction = options.introduction;
    this.permissionMode = options.permissionMode;
    session.events.subscribe({
      next: (event) => {
        this.track(event);
        const translated = toAgentEvent(event);
        if (translated) this.events.next(translated);
      },
      error: (error) => {
        this.modeChanges.unsubscribe();
        this.events.error(error);
      },
      complete: () => {
        this.modeChanges.unsubscribe();
        this.events.complete();
      },
    });
    this.modeChanges.add(
      options.permissionModes.subscribe((mode) => this.changeMode(mode)),
    );
  }

  public override get id(): string {
    return this.session.id;
  }

  public override get runtimeKind(): RuntimeKind {
    return this.options.runtimeKind;
  }

  public override get isFree(): boolean {
    return !this.isRunning && !this.hasBackgroundWork;
  }

  public override get lastActiveAt(): number {
    return this.changedAt;
  }

  public override get isOutdated(): boolean {
    if (this.isRunning) return false;
    return (
      this.options.hasLostFolder() ||
      (this.isFree && this.options.hasNewSettings())
    );
  }

  public override async send(text: string): Promise<void> {
    // Команду вроде `/compact` runtime узнаёт только в самом начале.
    const introduction = text.startsWith('/') ? null : this.introduction;
    await this.modeChanged;
    this.isRunning = true;
    try {
      await this.session.send(
        introduction ? `${introduction}\n\n${text}` : text,
      );
      if (introduction) this.introduction = null;
    } catch (error) {
      if (error instanceof RuntimeUpdatingException)
        throw new RuntimeUpdating(error.message, { cause: error });
      throw error;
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
    answers: QuestionAnswerDto[] | null,
  ): void {
    this.session.answerQuestions(formId, answers);
  }

  public override close(): Promise<void> {
    this.modeChanges.unsubscribe();
    return this.session.close();
  }

  /**
   * Ждать, пока агент освободится, нельзя: фоновая работа может не закончиться
   * никогда, и всё это время он действовал бы без вопросов.
   */
  private changeMode(mode: PermissionMode): void {
    if (mode === this.permissionMode) return;

    this.permissionMode = mode;
    this.modeChanged = this.modeChanged.then(() => this.applyMode(mode));
    this.modeChanged.catch((error: unknown) => {
      this.events.error(error);
      void this.close().catch(() => {});
    });
  }

  private async applyMode(mode: PermissionMode): Promise<void> {
    try {
      await this.session.setPermissionMode(mode);
    } catch (error) {
      if (mode === PermissionMode.Ask)
        throw new PermissionsTightened(String(error), { cause: error });
      // Агент и дальше спрашивает, это безопасно.
      this.logger.warn(`The agent still asks for permissions: ${error}`);
    }
  }

  private track(event: RuntimeSessionEvent): void {
    switch (event.type) {
      case RuntimeSessionEventType.RunStarted:
        this.isRunning = true;
        break;
      case RuntimeSessionEventType.RunFinished:
        this.isRunning = false;
        break;
      case RuntimeSessionEventType.BackgroundWork:
        this.hasBackgroundWork = event.workIds.length > 0;
        break;
      default:
        return;
    }
    this.changedAt = Date.now();
  }
}

const toAgentEvent = (event: RuntimeSessionEvent): AgentEvent | null => {
  switch (event.type) {
    case RuntimeSessionEventType.BackgroundWork:
      return null;
    case RuntimeSessionEventType.RunFinished: {
      const { result, reason } = event;
      return {
        type: AgentEventType.RunFinished,
        result:
          result === RunResult.Failed
            ? { status: RunStatus.Failed, failureReason: reason }
            : { status: result },
      };
    }
    case RuntimeSessionEventType.Action: {
      const { id, title, status } = event.action;
      return { type: AgentEventType.Action, actionId: id, title, status };
    }
    case RuntimeSessionEventType.ApprovalRequested: {
      const { id, title, description, options } = event.approval;
      return {
        type: AgentEventType.ApprovalRequested,
        approvalId: id,
        title,
        description,
        options: [...options],
      };
    }
    default:
      return event;
  }
};
