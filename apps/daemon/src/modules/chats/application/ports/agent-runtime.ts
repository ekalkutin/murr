import type { Observable } from 'rxjs';

import type {
  ActionStatus,
  ApprovalOptionDto,
  QuestionAnswerDto,
  QuestionDto,
} from '@murr/contracts/daemon/chats';

import type { RunResult } from '../../domain/chat-rules.js';

export const AgentEventType = {
  RunStarted: 'run-started',
  RunWaiting: 'run-waiting',
  RunResumed: 'run-resumed',
  RunFinished: 'run-finished',
  MessageChunk: 'message-chunk',
  Message: 'message',
  Action: 'action',
  ApprovalRequested: 'approval-requested',
  ApprovalClosed: 'approval-closed',
  QuestionsAsked: 'questions-asked',
  QuestionsClosed: 'questions-closed',
} as const;

/** Все id здесь выдаёт runtime. */
export type AgentEvent = Readonly<
  | { type: typeof AgentEventType.RunStarted }
  | { type: typeof AgentEventType.RunWaiting }
  | { type: typeof AgentEventType.RunResumed }
  | { type: typeof AgentEventType.RunFinished; result: RunResult }
  | {
      type: typeof AgentEventType.MessageChunk;
      messageId: string;
      text: string;
    }
  /** Заменяет всё, что пришло частями. */
  | { type: typeof AgentEventType.Message; messageId: string; text: string }
  | {
      type: typeof AgentEventType.Action;
      actionId: string;
      title: string;
      status: ActionStatus;
    }
  | {
      type: typeof AgentEventType.ApprovalRequested;
      approvalId: string;
      title: string;
      description: string | null;
      options: ApprovalOptionDto[];
    }
  | { type: typeof AgentEventType.ApprovalClosed; approvalId: string }
  | {
      type: typeof AgentEventType.QuestionsAsked;
      formId: string;
      questions: QuestionDto[];
    }
  /** Агенту ответ больше не нужен. */
  | { type: typeof AgentEventType.QuestionsClosed; formId: string }
>;

export abstract class AgentSession {
  /** По нему сессию продолжают, даже после перезапуска daemon. */
  public abstract readonly id: string;
  /** Завершается после `close()`, а если runtime упал — ошибкой. */
  public abstract readonly events: Observable<AgentEvent>;

  /** Во время работы агента сообщение дополняет текущий run. */
  public abstract send(text: string): Promise<void>;
  public abstract stop(): Promise<void>;
  public abstract answerApproval(approvalId: string, optionId: string): void;
  /** `null` — пользователь не стал отвечать, агент при этом продолжает работу. */
  public abstract answerQuestions(
    formId: string,
    answers: QuestionAnswerDto[] | null,
  ): void;
  public abstract close(): Promise<void>;
}

export type OpenSessionOptions = Readonly<{
  agentId: string;
  /** `null` начинает новую сессию. */
  sessionId: string | null;
}>;

/** Открывает сессию агента в его папке и с его инструкциями. */
export abstract class AgentRuntime {
  public abstract open(options: OpenSessionOptions): Promise<AgentSession>;
}
