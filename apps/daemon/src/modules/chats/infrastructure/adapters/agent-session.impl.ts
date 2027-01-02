import { hash } from 'node:crypto';

import { Logger } from '@nestjs/common';
import { Subject, Subscription, type Observable } from 'rxjs';

import {
  RunStatus,
  type QuestionAnswerDto,
} from '@murr/contracts/daemon/chats';
import { PermissionMode } from '@murr/contracts/server/agents';
import type { RuntimeKind } from '@murr/contracts/server/machines';

import { describeErasedMemory } from '../../../memory/index.js';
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
  /** Уходит вместе с первым сообщением и после сжатия истории. */
  introduction: string;
  /** Нынешние инструкции. */
  instructions: () => string;
  /** Тех инструкций, которые сессия уже получила. */
  instructionsHash: string | null;
  /** Нынешняя память агента: `null`, если её нет, `undefined`, если не прочитать. */
  memory: () => string | null | undefined;
  /** Той памяти, которую сессия уже получила. */
  memoryHash: string | null;
  /** Режим, в котором сессию открыли. */
  permissionMode: PermissionMode;
  /** Нынешний режим и все следующие. */
  permissionModes: Observable<PermissionMode>;
  /** Не считая режима прав: он меняется без новой сессии. */
  hasNewSettings: () => boolean;
  /** У агента забрали папку или программу, с которой сессию открыли. */
  hasLostAccess: () => boolean;
}>;

/** `/compact`, но не сообщение, которое начинается с пути. */
const COMMAND = /^\/[^\s/]+(?:\s|$)/;

/** Сессия runtime на языке чатов. */
export class AgentSessionImpl extends AgentSession {
  public override readonly events = new Subject<AgentEvent>();
  private readonly logger = new Logger('Chats');
  private readonly modeChanges = new Subscription();
  private permissionMode: PermissionMode;
  /** Пока новый режим не начал действовать, сообщения ждут. */
  private modeChanged: Promise<void> = Promise.resolve();
  private introduction: string | null;
  private knownInstructionsHash: string | null;
  private knownMemoryHash: string | null;
  private isRunning = false;
  private hasBackgroundWork = false;
  private changedAt = Date.now();

  constructor(
    private readonly session: RuntimeSession,
    private readonly options: Options,
  ) {
    super();
    this.introduction = options.introduction;
    this.knownInstructionsHash = options.instructionsHash;
    this.knownMemoryHash = options.memoryHash;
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

  public override get instructionsHash(): string | null {
    return this.knownInstructionsHash;
  }

  public override get memoryHash(): string | null {
    return this.knownMemoryHash;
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
      this.options.hasLostAccess() ||
      (this.isFree && this.options.hasNewSettings())
    );
  }

  public override async send(text: string): Promise<void> {
    await this.modeChanged;
    this.isRunning = true;
    try {
      // Команду runtime узнаёт только в самом начале.
      if (COMMAND.test(text)) await this.session.send(text);
      else await this.sendWithNews(text);
    } catch (error) {
      if (error instanceof RuntimeUpdatingException)
        throw new RuntimeUpdating(error.message, { cause: error });
      throw error;
    }
  }

  /** Вместе с сообщением сообщает то, чего агент ещё не знает. */
  private async sendWithNews(text: string): Promise<void> {
    const instructions = this.options.instructions();
    const currentHash = hashOf(instructions);
    const update =
      currentHash === this.knownInstructionsHash
        ? null
        : describeInstructions(instructions);

    const memory = this.options.memory();
    const memoryHash =
      memory === undefined ? this.knownMemoryHash : memory && hashOf(memory);
    const memoryUpdate =
      memoryHash === this.knownMemoryHash
        ? null
        : (memory ?? describeErasedMemory());

    const { introduction, knownInstructionsHash, knownMemoryHash } = this;
    // До отправки: пока она идёт, историю могут сжать, и сообщать придётся снова.
    this.introduction = null;
    this.knownInstructionsHash = currentHash;
    this.knownMemoryHash = memoryHash;
    try {
      await this.session.send(
        [introduction, update, memoryUpdate, text].filter(Boolean).join('\n\n'),
      );
    } catch (error) {
      this.introduction = introduction;
      this.knownInstructionsHash = knownInstructionsHash;
      this.knownMemoryHash = knownMemoryHash;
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
      case RuntimeSessionEventType.HistoryCompacted:
        this.introduction = this.options.introduction;
        this.knownInstructionsHash = null;
        this.knownMemoryHash = null;
        break;
      default:
        return;
    }
    this.changedAt = Date.now();
  }
}

export const hashOf = (instructions: string): string =>
  hash('sha256', instructions);

/** Claude и Codex продолжают сессию с инструкциями её первого сообщения. */
const describeInstructions = (instructions: string): string =>
  [
    '<murr-instructions>',
    'Your current instructions. They replace all the earlier ones:',
    instructions,
    '</murr-instructions>',
  ].join('\n');

const toAgentEvent = (event: RuntimeSessionEvent): AgentEvent | null => {
  switch (event.type) {
    case RuntimeSessionEventType.BackgroundWork:
      return null;
    case RuntimeSessionEventType.HistoryCompacted:
      return { type: AgentEventType.InstructionsForgotten };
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
