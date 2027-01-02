import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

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
  type BackgroundWork,
  type ClientConnection,
  type CreateElicitationRequest,
  type CreateElicitationResponse,
  type NewSessionRequest,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type SessionConfigOption,
  type ToolCallLocation,
  type ToolCallUpdate,
  type UpdateSessionNotification,
} from '@agentclientprotocol/sdk/experimental/v2';
import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { z } from 'zod';

import type { QuestionAnswerDto } from '@murr/contracts/daemon/chats';
import { PermissionMode } from '@murr/contracts/server/agents';

import { MURR_VERSION } from '../../../../shared/murr-version.js';
import {
  RuntimeSessionFailedException,
  RuntimeSessionNotFoundException,
} from '../../application/exceptions/index.js';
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
import { readElicitationForm } from './elicitation-form.js';

type Adapter = Pick<AdapterProcess, 'stream' | 'stop'>;

/** Чем отличаются сессии разных адаптеров. */
export type AcpProfile = Readonly<{
  permissionModes: Record<PermissionMode, string>;
  /** Начатая работа закончится в прежнем режиме. */
  appliesModeToNextRun?: boolean;
  setup?: (
    options: OpenRuntimeSessionOptions,
  ) => Pick<NewSessionRequest, 'mcpServers' | '_meta'>;
}>;

const OPEN_TIMEOUT_MS = 60_000;
/** Идущий run мог принять сообщение и закончиться, тогда нового не будет. */
const RUN_START_TIMEOUT_MS = 10_000;
const MODE_CONFIG_ID = 'mode';
const RESOURCE_NOT_FOUND = -32002;

const APPROVAL_OPTION_KINDS: Record<string, ApprovalOptionKind> = {
  allow_once: ApprovalOptionKind.Approve,
  reject_once: ApprovalOptionKind.Reject,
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
  /** Файлы, которых касается действие, по его id. */
  private readonly locations = new Map<string, readonly string[]>();
  /** Параметры инструментов MCP по id действия. */
  private readonly mcpArguments = new Map<string, string>();
  private readonly approvals = new Map<string, (optionId: string) => void>();
  private readonly forms = new Map<
    string,
    (answers: readonly QuestionAnswerDto[] | null) => void
  >();
  private sessionId?: string;
  private runStatus: 'running' | 'waiting' | null = null;
  /** Сообщение уже ушло, но о начале run адаптер говорит не сразу. */
  private runExpectedUntil = 0;
  private backgroundWork: readonly string[] = [];
  private isClosing = false;

  private constructor(
    private readonly adapter: Adapter,
    private readonly profile: AcpProfile,
  ) {
    super();
    this.connection = client({ name: 'murr' })
      .onNotification(methods.client.session.update, ({ params }) =>
        this.handleUpdate(params),
      )
      .onRequest(
        methods.client.session.requestPermission,
        ({ params, signal }) => this.requestApproval(params, signal),
      )
      .onRequest(methods.client.elicitation.create, ({ params, signal }) =>
        this.askQuestions(params, signal),
      )
      .connect(adapter.stream);
    void this.connection.closed.then(() => this.handleConnectionClosed());
  }

  public static async open(
    adapter: Adapter,
    profile: AcpProfile,
    options: OpenRuntimeSessionOptions,
  ): Promise<AcpSession> {
    const session = new AcpSession(adapter, profile);

    try {
      await session.start(options);
      return session;
    } catch (error) {
      const failure = await session.failure(error);
      await session.close().catch((reason: unknown) => {
        session.logger.warn(reason);
      });
      throw failure;
    }
  }

  public override get id(): string {
    if (!this.sessionId) throw new Error('The session is not open yet');
    return this.sessionId;
  }

  public override async send(text: string): Promise<void> {
    this.runExpectedUntil = Infinity;
    try {
      await this.connection.agent.request(methods.agent.session.prompt, {
        sessionId: this.id,
        prompt: [{ type: 'text', text }],
      });
      // Идущий run принял сообщение сам, и нового не будет.
      if (this.runExpectedUntil === Infinity)
        this.runExpectedUntil = this.runStatus
          ? 0
          : Date.now() + RUN_START_TIMEOUT_MS;
    } catch (error) {
      this.runExpectedUntil = 0;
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

  public override answerQuestions(
    formId: string,
    answers: readonly QuestionAnswerDto[] | null,
  ): void {
    this.forms.get(formId)?.(answers);
  }

  public override async setPermissionMode(mode: PermissionMode): Promise<void> {
    const isTooLate =
      mode === PermissionMode.Ask &&
      this.profile.appliesModeToNextRun &&
      this.hasAgentsAtWork;
    if (isTooLate)
      throw new RuntimeSessionFailedException(
        'the work was stopped, because it could not start asking for permissions halfway',
      );

    try {
      const { configOptions } = await this.connection.agent.request(
        methods.agent.session.setConfigOption,
        {
          sessionId: this.id,
          configId: MODE_CONFIG_ID,
          type: 'id',
          value: this.profile.permissionModes[mode],
        },
      );
      this.checkMode(mode, configOptions);
    } catch (error) {
      throw await this.failure(error);
    }
  }

  public override async close(): Promise<void> {
    this.isClosing = true;
    this.connection.close();
    const { hasEnded } = await this.adapter.stop();
    this.events.complete();
    if (!hasEnded)
      throw new RuntimeSessionFailedException('its processes did not stop');
  }

  private async start(options: OpenRuntimeSessionOptions): Promise<void> {
    const { folder, additionalFolders, instructions, sessionId } = options;
    const mode = this.profile.permissionModes[options.permissionMode];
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
        capabilities: { elicitation: { form: {} } },
      },
      timeout,
    );
    if (instructions && !capabilities?.session?.systemPrompt)
      throw new RuntimeSessionFailedException(
        'the runtime does not accept instructions',
      );

    const setup = {
      ...this.profile.setup?.(options),
      cwd: folder,
      additionalDirectories: [...(additionalFolders ?? [])],
      configOptions: [
        { configId: MODE_CONFIG_ID, type: 'id' as const, value: mode },
      ],
      ...(instructions && {
        systemPrompt: {
          mode: 'append',
          content: [{ type: 'text' as const, text: instructions }],
        },
      }),
    };
    if (sessionId) {
      this.sessionId = sessionId;
      const resumed = await agent
        .request(methods.agent.session.resume, { ...setup, sessionId }, timeout)
        .catch((error: unknown) => {
          if (!isSessionMissing(error)) throw error;
          throw new RuntimeSessionNotFoundException(sessionId, {
            cause: error,
          });
        });
      this.checkMode(options.permissionMode, resumed.configOptions);
    } else {
      const created = await agent.request(
        methods.agent.session.new,
        setup,
        timeout,
      );
      this.sessionId = created.sessionId;
      this.checkMode(options.permissionMode, created.configOptions);
    }
  }

  /**
   * Значение, которое ему не подошло, адаптер пропускает молча. Без вопросов
   * агент менял бы файлы и там, где пользователь ждёт запроса.
   */
  private checkMode(
    permissionMode: PermissionMode,
    options: SessionConfigOption[] | undefined,
  ): void {
    const expected = this.profile.permissionModes[permissionMode];
    const option = options?.find(({ configId }) => configId === MODE_CONFIG_ID);
    const current = option && 'currentValue' in option && option.currentValue;
    if (current === expected) return;

    if (permissionMode === PermissionMode.Ask)
      throw new RuntimeSessionFailedException(
        `the runtime works in the mode "${current}" instead of "${expected}"`,
      );
    this.logger.warn(
      `The runtime did not accept the mode "${expected}" and works in "${current}"`,
    );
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
    else if (
      SessionUpdate.isCompactionUpdate(update) &&
      update.status === 'completed'
    )
      this.events.next({ type: RuntimeSessionEventType.HistoryCompacted });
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
    if (!previous) {
      this.runExpectedUntil = 0;
      this.events.next({ type: RuntimeSessionEventType.RunStarted });
    }
    if (isWaiting && previous !== 'waiting')
      this.events.next({ type: RuntimeSessionEventType.RunWaiting });
    if (!isWaiting && previous === 'waiting')
      this.events.next({ type: RuntimeSessionEventType.RunResumed });
  }

  /** Команда в фоне новых действий не начнёт, а субагент может. */
  private get hasAgentsAtWork(): boolean {
    return (
      !!this.runStatus ||
      Date.now() < this.runExpectedUntil ||
      this.backgroundWork.some((id) => !id.startsWith('terminal:'))
    );
  }

  private handleBackground(update: StateUpdate): void {
    const background: BackgroundWork[] =
      'background' in update && Array.isArray(update.background)
        ? update.background
        : [];
    const workIds = background.map(backgroundWorkId).toSorted();
    if (isDeepStrictEqual(workIds, this.backgroundWork)) return;

    this.backgroundWork = workIds;
    this.events.next({ type: RuntimeSessionEventType.BackgroundWork, workIds });
  }

  /** ACP присылает только изменившиеся поля. */
  private handleAction(update: ToolCallUpdate): void {
    const { toolCallId: id, title, status, locations } = update;
    if (locations) this.locations.set(id, pathsOf(locations));
    const mcpArguments = mcpArgumentsOf(update);
    if (mcpArguments) this.mcpArguments.set(id, mcpArguments);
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

    const approval = toApproval(request, this.describeSubject(request));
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

  private describeSubject({
    subject,
  }: RequestPermissionRequest): ApprovalSubject {
    if (!subject) return { details: [] };
    if (RequestPermissionSubject.isCommand(subject))
      return { command: subject.command, details: [] };
    if (!RequestPermissionSubject.isToolCall(subject)) return { details: [] };

    const { toolCallId, title, rawInput, locations } = subject.toolCall;
    const action = title ?? this.actions.get(toolCallId)?.title;
    const mcpArguments =
      mcpArgumentsOf(subject.toolCall) ?? this.mcpArguments.get(toolCallId);
    // Среди них может быть и `command`, но это не команда.
    if (mcpArguments) return { action, details: [mcpArguments] };

    const input = approvalInputSchema.parse(rawInput);
    const { command } = input;
    const permissions = input.permissions ?? input.additionalPermissions;
    const paths = locations
      ? pathsOf(locations)
      : (this.locations.get(toolCallId) ?? []);
    return {
      action,
      command,
      details: [
        input.serverName,
        input.url,
        // Из команды адаптер достаёт пути сам, и не все.
        command === undefined ? paths.join('\n') : undefined,
        input.plan,
        permissions ? JSON.stringify(permissions, null, 2) : undefined,
      ],
    };
  }

  /** Вопросы, которые нельзя показать, отменяет: ответить на них некому. */
  private async askQuestions(
    request: CreateElicitationRequest,
    signal: AbortSignal,
  ): Promise<CreateElicitationResponse> {
    const form = readElicitationForm(request);
    if (signal.aborted || !form) return { action: 'cancel' };

    const formId = randomUUID();
    const { promise, resolve } =
      Promise.withResolvers<CreateElicitationResponse>();
    this.forms.set(formId, (answers) => resolve(form.toResponse(answers)));
    signal.addEventListener('abort', () => resolve({ action: 'cancel' }), {
      once: true,
    });
    this.events.next({
      type: RuntimeSessionEventType.QuestionsAsked,
      formId,
      questions: form.questions,
    });

    const response = await promise;
    this.forms.delete(formId);
    this.events.next({ type: RuntimeSessionEventType.QuestionsClosed, formId });
    return response;
  }

  private async handleConnectionClosed(): Promise<void> {
    if (this.isClosing) return;

    this.isClosing = true;
    const failure = await this.failure();
    // Его вывод не пишем: там бывают сообщения чата.
    this.logger.warn(failure.message);
    this.events.error(failure);
  }

  private async failure(
    error?: unknown,
  ): Promise<RuntimeSessionFailedException | RuntimeSessionNotFoundException> {
    if (
      error instanceof RuntimeSessionFailedException ||
      error instanceof RuntimeSessionNotFoundException
    )
      return error;

    const { aborted: isConnectionClosed } = this.connection.signal;
    const reason =
      error instanceof RequestError && !isConnectionClosed
        ? describe(error)
        : `the adapter ${(await this.adapter.stop()).outcome}`;

    return new RuntimeSessionFailedException(reason, { cause: error });
  }
}

const isSessionMissing = (error: unknown): boolean =>
  error instanceof RequestError && error.code === RESOURCE_NOT_FOUND;

/** У каждого вида фоновой работы свой id. */
const backgroundWorkId = (work: BackgroundWork): string => {
  const { type, terminalId, toolCallId, sessionId } = work as Record<
    string,
    unknown
  >;
  return `${type}:${terminalId ?? toolCallId ?? sessionId ?? ''}`;
};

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

const pathsOf = (locations: readonly ToolCallLocation[]): string[] => [
  ...new Set(locations.map(({ path }) => path)),
];

/** Claude называет сам инструмент, а Codex отмечает вызов и кладёт глубже. */
const mcpArgumentsOf = ({
  name,
  rawInput,
  _meta,
}: ToolCallUpdate): string | null => {
  if (!rawInput || typeof rawInput !== 'object') return null;
  if (name?.startsWith('mcp__')) return JSON.stringify(rawInput, null, 2);
  return _meta?.is_mcp_tool_call && 'arguments' in rawInput
    ? JSON.stringify(rawInput.arguments, null, 2)
    : null;
};

/** Что именно одобряют: сама команда, а не рассказ агента о ней. */
type ApprovalSubject = Readonly<{
  action?: string;
  command?: string;
  details: (string | undefined)[];
}>;

const optionalText = z.string().optional().catch(undefined);

const approvalInputSchema = z
  .object({
    command: optionalText,
    serverName: optionalText,
    url: optionalText,
    plan: optionalText,
    permissions: z.json().optional().catch(undefined),
    additionalPermissions: z.json().optional().catch(undefined),
  })
  .catch({});

/** С ним Codex просит выполнить команду, а у Claude Code заголовок — команда. */
const COMMAND_TITLE = 'Run command?';

const EXPLANATION = 'Reason: ';

/** Одним абзацем, иначе агент выдал бы его конец за команду или путь. */
const toExplanation = (description: string | null | undefined): string => {
  const text = (description ?? '')
    .replace(/^Reason: /, '')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
  return text && EXPLANATION + text;
};

const toApproval = (
  request: RequestPermissionRequest,
  { action, command, details }: ApprovalSubject,
): Approval => {
  const { description, options } = request;
  const isCommand = request.title === COMMAND_TITLE && command !== undefined;
  const title = isCommand ? command : request.title;
  const parts = [
    toExplanation(description),
    ...(isCommand ? [] : [action, command]),
    ...details.filter((detail) => !title.endsWith(` ${detail}`)),
  ];

  return {
    id: randomUUID(),
    title,
    description:
      [...new Set(parts)]
        .filter((part) => part && part !== title)
        .join('\n\n') || null,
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
