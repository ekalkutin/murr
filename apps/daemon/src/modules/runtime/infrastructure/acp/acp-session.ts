import { randomUUID } from 'node:crypto';

import {
  client,
  ContentBlock,
  IdleStateUpdate,
  methods,
  PROTOCOL_VERSION,
  RequestError,
  RequestPermissionSubject,
  SessionUpdate,
  StateUpdate,
  type ClientConnection,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type ToolCallUpdate,
  type UpdateSessionNotification,
} from '@agentclientprotocol/sdk/experimental/v2';
import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import { MURR_VERSION } from '../../../../shared/murr-version.js';
import { RuntimeSessionFailedException } from '../../application/exceptions/index.js';
import {
  ActionStatus,
  ApprovalOptionKind,
  RunResult,
  RuntimeSession,
  RuntimeSessionEventType,
  type AgentAction,
  type Approval,
  type OpenRuntimeSessionOptions,
  type RuntimeSessionEvent,
} from '../../application/ports/index.js';

import type { AdapterProcess } from './adapter-process.js';

type Adapter = Pick<AdapterProcess, 'stream' | 'lastOutput' | 'stop'>;

const OPEN_TIMEOUT_MS = 60_000;

const APPROVAL_OPTION_KINDS: Record<string, ApprovalOptionKind> = {
  allow_once: ApprovalOptionKind.ApproveOnce,
  allow_always: ApprovalOptionKind.ApproveAlways,
  reject_once: ApprovalOptionKind.RejectOnce,
  reject_always: ApprovalOptionKind.RejectAlways,
};

const ACTION_STATUSES: Record<string, ActionStatus> = {
  pending: ActionStatus.Pending,
  in_progress: ActionStatus.Running,
  paused: ActionStatus.Running,
  completed: ActionStatus.Completed,
  failed: ActionStatus.Failed,
  cancelled: ActionStatus.Cancelled,
};

const CANCELLED: RequestPermissionResponse = {
  outcome: { outcome: 'cancelled' },
};

/** Сессия ACP v2. Один процесс адаптера обслуживает одну сессию. */
export class AcpSession extends RuntimeSession {
  public override readonly events = new Subject<RuntimeSessionEvent>();
  private readonly logger = new Logger('Runtime');
  private readonly connection: ClientConnection;
  private readonly actions = new Map<string, AgentAction>();
  private readonly approvals = new Map<string, (optionId: string) => void>();
  private sessionId?: string;
  private runStatus: 'running' | 'waiting' | null = null;
  private hasBackgroundWork = false;
  private isClosing = false;

  private constructor(private readonly adapter: Adapter) {
    super();
    this.connection = client({ name: 'murr' })
      .onNotification(methods.client.session.update, ({ params }) =>
        this.handleUpdate(params),
      )
      .onRequest(
        methods.client.session.requestPermission,
        ({ params, signal }) => this.requestApproval(params, signal),
      )
      .connect(adapter.stream);
    void this.connection.closed.then(() => this.handleConnectionClosed());
  }

  public static async open(
    adapter: Adapter,
    options: OpenRuntimeSessionOptions,
  ): Promise<AcpSession> {
    const session = new AcpSession(adapter);

    try {
      await session.start(options);
      return session;
    } catch (error) {
      const failure = await session.failure(error);
      await session.close();
      throw failure;
    }
  }

  public override get id(): string {
    if (!this.sessionId) throw new Error('The session is not open yet');
    return this.sessionId;
  }

  public override async send(text: string): Promise<void> {
    try {
      await this.connection.agent.request(methods.agent.session.prompt, {
        sessionId: this.id,
        prompt: [{ type: 'text', text }],
      });
    } catch (error) {
      throw await this.failure(error);
    }
  }

  public override async stop(): Promise<void> {
    try {
      await this.connection.agent.notify(methods.agent.session.cancel, {
        sessionId: this.id,
      });
    } catch (error) {
      throw await this.failure(error);
    }
  }

  public override answerApproval(approvalId: string, optionId: string): void {
    this.approvals.get(approvalId)?.(optionId);
  }

  public override async close(): Promise<void> {
    this.isClosing = true;
    this.connection.close();
    await this.adapter.stop();
    this.events.complete();
  }

  private async start(options: OpenRuntimeSessionOptions): Promise<void> {
    const { folder, instructions, sessionId } = options;
    const { agent } = this.connection;
    const timeout = {
      cancellationSignal: AbortSignal.timeout(OPEN_TIMEOUT_MS),
      stopWaitingOnCancel: true,
    };

    const { capabilities } = await agent.request(
      methods.agent.initialize,
      {
        protocolVersion: PROTOCOL_VERSION,
        info: { name: 'murr', version: MURR_VERSION },
      },
      timeout,
    );
    if (instructions && !capabilities?.session?.systemPrompt)
      throw new RuntimeSessionFailedException(
        'the runtime does not accept instructions',
      );

    const setup = {
      cwd: folder,
      ...(instructions && {
        systemPrompt: {
          mode: 'append',
          content: [{ type: 'text' as const, text: instructions }],
        },
      }),
    };
    if (sessionId) {
      this.sessionId = sessionId;
      await agent.request(
        methods.agent.session.resume,
        { ...setup, sessionId },
        timeout,
      );
    } else {
      const created = await agent.request(
        methods.agent.session.new,
        setup,
        timeout,
      );
      this.sessionId = created.sessionId;
    }
  }

  private handleUpdate({ sessionId, update }: UpdateSessionNotification): void {
    // У субагентов свои сессии, их переписка в чат не попадает.
    if (this.sessionId && sessionId !== this.sessionId) return;

    if (SessionUpdate.isStateUpdate(update)) this.handleState(update);
    else if (SessionUpdate.isToolCallUpdate(update)) this.handleAction(update);
    else if (SessionUpdate.isAgentMessageChunk(update))
      this.events.next({
        type: RuntimeSessionEventType.MessageChunk,
        messageId: update.messageId,
        text: textOf([update.content]),
      });
    else if (SessionUpdate.isAgentMessage(update) && update.content)
      this.events.next({
        type: RuntimeSessionEventType.Message,
        messageId: update.messageId,
        text: textOf(update.content),
      });
  }

  /** ACP присылает снимки состояния, и один и тот же может прийти дважды. */
  private handleState(update: StateUpdate): void {
    const previous = this.runStatus;
    this.handleBackground(update);

    if (StateUpdate.isIdle(update)) {
      this.runStatus = null;
      if (previous) this.events.next(runFinished(update));
      return;
    }

    const isWaiting = StateUpdate.isRequiresAction(update);
    if (!isWaiting && !StateUpdate.isRunning(update)) return;

    this.runStatus = isWaiting ? 'waiting' : 'running';
    // Run может начаться сразу с ожидания.
    if (!previous)
      this.events.next({ type: RuntimeSessionEventType.RunStarted });
    if (isWaiting && previous !== 'waiting')
      this.events.next({ type: RuntimeSessionEventType.RunWaiting });
    if (!isWaiting && previous === 'waiting')
      this.events.next({ type: RuntimeSessionEventType.RunResumed });
  }

  private handleBackground(update: StateUpdate): void {
    const isActive =
      'background' in update &&
      Array.isArray(update.background) &&
      update.background.length > 0;
    if (isActive === this.hasBackgroundWork) return;

    this.hasBackgroundWork = isActive;
    this.events.next({
      type: RuntimeSessionEventType.BackgroundWork,
      isActive,
    });
  }

  /** ACP присылает только изменившиеся поля. */
  private handleAction(update: ToolCallUpdate): void {
    const { toolCallId: id, title, status } = update;
    const previous = this.actions.get(id);
    const action: AgentAction = {
      id,
      title: title ?? previous?.title ?? '',
      status:
        (status && ACTION_STATUSES[status]) ||
        previous?.status ||
        ActionStatus.Pending,
    };
    if (previous?.title === action.title && previous.status === action.status)
      return;

    this.actions.set(id, action);
    this.events.next({ type: RuntimeSessionEventType.Action, action });
  }

  private async requestApproval(
    request: RequestPermissionRequest,
    signal: AbortSignal,
  ): Promise<RequestPermissionResponse> {
    if (signal.aborted) return CANCELLED;

    const approval = toApproval(request);
    if (approval.options.length === 0) return CANCELLED;

    const { promise, resolve } =
      Promise.withResolvers<RequestPermissionResponse>();
    this.approvals.set(approval.id, (optionId) => {
      if (approval.options.some(({ id }) => id === optionId))
        resolve({ outcome: { outcome: 'selected', optionId } });
    });
    signal.addEventListener('abort', () => resolve(CANCELLED), { once: true });
    this.events.next({
      type: RuntimeSessionEventType.ApprovalRequested,
      approval,
    });

    const response = await promise;
    this.approvals.delete(approval.id);
    this.events.next({
      type: RuntimeSessionEventType.ApprovalClosed,
      approvalId: approval.id,
    });
    return response;
  }

  private async handleConnectionClosed(): Promise<void> {
    if (this.isClosing) return;

    this.isClosing = true;
    const failure = await this.failure();
    const output = this.adapter.lastOutput();
    if (output) this.logger.warn(output);
    this.events.error(failure);
  }

  private async failure(
    error?: unknown,
  ): Promise<RuntimeSessionFailedException> {
    if (error instanceof RuntimeSessionFailedException) return error;

    const { aborted: isConnectionClosed } = this.connection.signal;
    const reason =
      error instanceof RequestError && !isConnectionClosed
        ? describe(error)
        : `the adapter ${await this.adapter.stop()}`;

    return new RuntimeSessionFailedException(reason, { cause: error });
  }
}

const textOf = (content: ContentBlock[]): string =>
  content
    .filter(ContentBlock.isText)
    .map(({ text }) => text)
    .join('');

const runFinished = (update: IdleStateUpdate): RuntimeSessionEvent => {
  const { stopReason } = update;
  const type = RuntimeSessionEventType.RunFinished;

  if (!stopReason || stopReason === 'end_turn')
    return { type, result: RunResult.Completed, reason: null };
  if (stopReason === 'cancelled')
    return { type, result: RunResult.Cancelled, reason: null };

  const message = IdleStateUpdate.isError(update) && update.error?.message;
  return { type, result: RunResult.Failed, reason: message || stopReason };
};

const toApproval = (request: RequestPermissionRequest): Approval => {
  const { title, description, subject, options } = request;
  const command =
    subject && RequestPermissionSubject.isCommand(subject)
      ? subject.command
      : null;

  return {
    id: randomUUID(),
    title,
    description: description ?? command,
    // Вариант неизвестного вида нельзя показать: неясно, одобряет он или нет.
    options: options.flatMap(({ optionId, name, kind }) => {
      const knownKind = APPROVAL_OPTION_KINDS[kind];
      return knownKind ? [{ id: optionId, name, kind: knownKind }] : [];
    }),
  };
};

const describe = ({ message, data }: RequestError): string => {
  if (data instanceof DOMException && data.name === 'TimeoutError')
    return 'the runtime did not answer in time';

  const details =
    data && typeof data === 'object' && 'details' in data ? data.details : null;

  return typeof details === 'string' ? `${message}: ${details}` : message;
};
