import type { Observable } from 'rxjs';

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
  BackgroundWork: 'background-work',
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

export const ApprovalOptionKind = {
  ApproveOnce: 'approve-once',
  ApproveAlways: 'approve-always',
  RejectOnce: 'reject-once',
  RejectAlways: 'reject-always',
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
  /**
   * Субагенты и команды, которые продолжают работать после run. Приходит до
   * `RunFinished`.
   */
  | {
      type: typeof RuntimeSessionEventType.BackgroundWork;
      isActive: boolean;
    }
>;

export abstract class RuntimeSession {
  /** По нему сессию продолжают, даже после перезапуска daemon. */
  public abstract readonly id: string;
  /** Завершается после `close()`, а если runtime упал — ошибкой. */
  public abstract readonly events: Observable<RuntimeSessionEvent>;

  /** Во время работы агента сообщение дополняет текущий run. */
  public abstract send(text: string): Promise<void>;
  public abstract stop(): Promise<void>;
  public abstract answerApproval(approvalId: string, optionId: string): void;
  public abstract close(): Promise<void>;
}
