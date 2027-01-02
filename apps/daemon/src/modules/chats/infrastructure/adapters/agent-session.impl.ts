import { EMPTY, mergeMap, of, type Observable } from 'rxjs';

import {
  RunStatus,
  type QuestionAnswerDto,
} from '@murr/contracts/daemon/chats';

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
  RuntimeUpdating,
  type AgentEvent,
} from '../../application/ports/index.js';

type Options = Readonly<{
  /** Уходит вместе с первым сообщением. */
  introduction: string;
  hasNewSettings: () => boolean;
}>;

/** Сессия runtime на языке чатов. */
export class AgentSessionImpl extends AgentSession {
  public override readonly events: Observable<AgentEvent>;
  private introduction: string | null;
  private isRunning = false;
  private hasBackgroundWork = false;

  constructor(
    private readonly session: RuntimeSession,
    private readonly options: Options,
  ) {
    super();
    this.introduction = options.introduction;
    this.events = session.events.pipe(
      mergeMap((event) => {
        this.track(event);
        const translated = toAgentEvent(event);
        return translated ? of(translated) : EMPTY;
      }),
    );
  }

  public override get id(): string {
    return this.session.id;
  }

  public override get isOutdated(): boolean {
    return (
      !this.isRunning &&
      !this.hasBackgroundWork &&
      this.options.hasNewSettings()
    );
  }

  public override async send(text: string): Promise<void> {
    // Команду вроде `/compact` runtime узнаёт только в самом начале.
    const introduction = text.startsWith('/') ? null : this.introduction;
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
    return this.session.close();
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
    }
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
