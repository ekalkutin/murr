import type { Observable } from 'rxjs';

import type {
  QuestionAnswerDto,
  QuestionDto,
} from '@murr/contracts/daemon/chats';
import type { PermissionMode } from '@murr/contracts/server/agents';

export const RuntimeSessionEventType = {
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
  BackgroundWork: 'background-work',
  HistoryCompacted: 'history-compacted',
} as const;

export const RunResult = {
  Completed: 'completed',
  Failed: 'failed',
  Cancelled: 'cancelled',
} as const;
export type RunResult = (typeof RunResult)[keyof typeof RunResult];

export const ActionStatus = {
  Pending: 'pending',
  Running: 'running',
  Completed: 'completed',
  Failed: 'failed',
  Cancelled: 'cancelled',
} as const;
export type ActionStatus = (typeof ActionStatus)[keyof typeof ActionStatus];

/**
 * Только про один запрос. Вариант «всегда» не показываем: runtime не говорит,
 * забудет ли он его вместе с сессией или запишет в свои настройки.
 */
export const ApprovalOptionKind = {
  Approve: 'approve',
  Reject: 'reject',
} as const;
export type ApprovalOptionKind =
  (typeof ApprovalOptionKind)[keyof typeof ApprovalOptionKind];

export type AgentAction = Readonly<{
  id: string;
  title: string;
  status: ActionStatus;
}>;

export type Approval = Readonly<{
  id: string;
  title: string;
  description: string | null;
  options: ReadonlyArray<
    Readonly<{ id: string; name: string; kind: ApprovalOptionKind }>
  >;
}>;

export type RuntimeSessionEvent = Readonly<
  | { type: typeof RuntimeSessionEventType.RunStarted }
  /** Без ответа или одобрения run не продолжится. */
  | { type: typeof RuntimeSessionEventType.RunWaiting }
  | { type: typeof RuntimeSessionEventType.RunResumed }
  | {
      type: typeof RuntimeSessionEventType.RunFinished;
      result: RunResult;
      /** Почему run не удался. */
      reason: string | null;
    }
  | {
      type: typeof RuntimeSessionEventType.MessageChunk;
      messageId: string;
      text: string;
    }
  /** Заменяет всё, что пришло частями. */
  | {
      type: typeof RuntimeSessionEventType.Message;
      messageId: string;
      text: string;
    }
  | { type: typeof RuntimeSessionEventType.Action; action: AgentAction }
  | {
      type: typeof RuntimeSessionEventType.ApprovalRequested;
      approval: Approval;
    }
  | { type: typeof RuntimeSessionEventType.ApprovalClosed; approvalId: string }
  | {
      type: typeof RuntimeSessionEventType.QuestionsAsked;
      formId: string;
      questions: QuestionDto[];
    }
  /** На вопросы ответили, или агенту ответ больше не нужен. */
  | { type: typeof RuntimeSessionEventType.QuestionsClosed; formId: string }
  /**
   * Все субагенты и команды, которые продолжают работать после run. Приходит до
   * `RunFinished`.
   */
  | {
      type: typeof RuntimeSessionEventType.BackgroundWork;
      workIds: readonly string[];
    }
  /** Runtime заменил переписку кратким пересказом: прежние сообщения могли пропасть. */
  | { type: typeof RuntimeSessionEventType.HistoryCompacted }
>;

export abstract class RuntimeSession {
  /** По нему сессию продолжают, даже после перезапуска daemon. */
  public abstract readonly id: string;
  /**
   * Завершается, когда сессию закрыли, в том числе перед обновлением runtime:
   * её можно продолжить по `id`. Если runtime упал, завершается ошибкой.
   */
  public abstract readonly events: Observable<RuntimeSessionEvent>;

  /** Во время работы агента сообщение дополняет текущий run. */
  public abstract send(text: string): Promise<void>;
  public abstract stop(): Promise<void>;
  public abstract answerApproval(approvalId: string, optionId: string): void;
  /** `null` — пользователь не стал отвечать, агент при этом продолжает работу. */
  public abstract answerQuestions(
    formId: string,
    answers: readonly QuestionAnswerDto[] | null,
  ): void;
  /**
   * Действует сразу, даже посреди работы. Бросает ошибку, если агент продолжил бы
   * работать без вопросов, хотя просили спрашивать.
   */
  public abstract setPermissionMode(mode: PermissionMode): Promise<void>;
  /** Бросает ошибку, если процессы runtime не завершились. */
  public abstract close(): Promise<void>;
}
