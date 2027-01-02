import type { Observable } from 'rxjs';

import type {
  ActionStatus,
  ApprovalOptionDto,
  QuestionAnswerDto,
  QuestionDto,
} from '@murr/contracts/daemon/chats';
import type { RuntimeKind } from '@murr/contracts/server/machines';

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
  InstructionsForgotten: 'instructions-forgotten',
} as const;

/**
 * Все id здесь выдаёт runtime. Id сообщений и действий различаются в пределах
 * run, id одобрений и вопросов — пока на них не ответили. Всё, что относится к
 * run, приходит до `RunFinished`: записи законченного run уже не меняются. Кроме
 * одобрений и вопросов: их закрывают `ApprovalClosed` и `QuestionsClosed`.
 */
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
  /** `instructionsHash` и `memoryHash` изменились, сохраните их. */
  | { type: typeof AgentEventType.InstructionsForgotten }
>;

export abstract class AgentSession {
  /** По нему сессию продолжают, даже после перезапуска daemon. */
  public abstract readonly id: string;
  /** Последних инструкций, которые агент получил. Сохраните вместе с `id`. */
  public abstract readonly instructionsHash: string | null;
  /** То же для памяти агента. `null`, если сессия о ней не знает. */
  public abstract readonly memoryHash: string | null;
  /**
   * Завершается, когда сессию закрыли, чтобы обновить runtime: следующее
   * сообщение продолжит её по `id`. Если runtime упал, завершается ошибкой.
   */
  public abstract readonly events: Observable<AgentEvent>;
  public abstract readonly runtimeKind: RuntimeKind;
  /** Агент ничего не делает, и в фоне от него ничего не осталось. */
  public abstract readonly isFree: boolean;
  /** Когда менялись run или работа в фоне. */
  public abstract readonly lastActiveAt: number;
  /**
   * Настройки агента изменились. Закройте сессию и продолжите её по `id`, чтобы
   * он их получил. Работу это не оборвёт, кроме одного случая: если у агента
   * забрали папку, сессия устарела, даже пока в фоне что-то осталось.
   */
  public abstract readonly isOutdated: boolean;

  /**
   * Во время работы агента сообщение дополняет текущий run. Бросает
   * `RuntimeUpdating`, если runtime уже обновляется: агент его не получил.
   */
  public abstract send(text: string): Promise<void>;
  public abstract stop(): Promise<void>;
  public abstract answerApproval(approvalId: string, optionId: string): void;
  /** `null` — пользователь не стал отвечать, агент при этом продолжает работу. */
  public abstract answerQuestions(
    formId: string,
    answers: QuestionAnswerDto[] | null,
  ): void;
  /**
   * Завершает процессы и ждёт их конца: потом папку агента могут удалить. Если
   * какие-то остались, бросает ошибку. Процесс, который агент запустил в своей
   * сессии ОС (`setsid`), runtime не видит.
   */
  public abstract close(): Promise<void>;
}

/** Runtime ответил, что такой сессии у него нет. Другие сбои сюда не относятся. */
export class RuntimeSessionNotFound extends Error {}

/** Пользователь включил «спрашивать», а продолжить с вопросами агент не мог. */
export class PermissionsTightened extends Error {}

/** Runtime обновляется. Дождитесь `whenUpdated()` и повторите. */
export class RuntimeUpdating extends Error {}

export type OpenSessionOptions = Readonly<{
  agentId: string;
  /** `null` начинает новую сессию. */
  sessionId: string | null;
  /** Сохранённый вместе с `sessionId`: новые инструкции агент получит один раз. */
  instructionsHash: string | null;
  memoryHash: string | null;
  /**
   * Срабатывает, если сессия не открылась или не закрылась вовремя: сразу
   * завершите её процессы.
   */
  signal: AbortSignal;
}>;

/** Открывает сессию агента в его папке и с его инструкциями. */
export abstract class AgentRuntime {
  /**
   * Бросает `RuntimeSessionNotFound`, если сессии с `sessionId` больше нет, и
   * `RuntimeUpdating`, если runtime обновляется.
   */
  public abstract open(options: OpenSessionOptions): Promise<AgentSession>;
  /** Ждёт конца обновления, а после отмены завершается ошибкой. */
  public abstract whenUpdated(
    agentId: string,
    signal: AbortSignal,
  ): Promise<void>;
}
