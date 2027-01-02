import {
  ApprovalStatus,
  ChatItemKind,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  RunStatus,
  type AccountMessageDto,
  type ActionDto,
  type AgentMessageDto,
  type ApprovalDto,
  type ChatDto,
  type ChatItemDto,
  type QuestionDto,
  type QuestionFormDto,
  type RunDto,
  type RunFailureCode,
} from '@murr/contracts/daemon/chats';

const MINUTE_MS = 60_000;
const ITEM_INTERVAL_MS = 20_000;

type Options = {
  /** When the conversation started. Without it the chat uses the real time. */
  minutesAgo?: number;
  id?: string;
};

const isPending = (item: ChatItemDto): item is ApprovalDto | QuestionFormDto =>
  (item.kind === ChatItemKind.Approval &&
    item.status === ApprovalStatus.Pending) ||
  (item.kind === ChatItemKind.QuestionForm &&
    item.status === QuestionFormStatus.Pending);

/** A chat as the daemon keeps it. Scenarios fill it in before the daemon starts. */
export class MockChat {
  readonly id: string;
  readonly agentId: string;
  readonly title: string;
  readonly runs: RunDto[] = [];
  readonly items: ChatItemDto[] = [];
  readPosition = 0;
  archivedAt?: string;

  #nextPosition = 0;
  #seedTime: number | null;
  #createdAt: string;
  #updatedAt: string;

  constructor(agentId: string, title: string, options: Options = {}) {
    const { minutesAgo, id = crypto.randomUUID() } = options;
    this.id = id;
    this.agentId = agentId;
    this.title = title;
    this.#seedTime =
      minutesAgo === undefined ? null : Date.now() - minutesAgo * MINUTE_MS;
    this.#createdAt = this.#now();
    this.#updatedAt = this.#createdAt;
  }

  get run(): RunDto {
    return this.runs.at(-1)!;
  }

  get pending(): (ApprovalDto | QuestionFormDto)[] {
    return this.items.filter(isPending);
  }

  get isActive(): boolean {
    return (
      this.run.status === RunStatus.Running ||
      this.run.status === RunStatus.Waiting
    );
  }

  startRun(): RunDto {
    this.restore();
    const startedAt = this.#now();
    const run: RunDto = {
      id: crypto.randomUUID(),
      chatId: this.id,
      position: this.#nextPosition++,
      status: RunStatus.Running,
      startedAt,
      endedAt: null,
    };
    this.runs.push(run);
    this.#updatedAt = startedAt;
    return run;
  }

  setRunStatus(
    status: RunStatus,
    failureReason: string | null = null,
    failureCode?: RunFailureCode,
  ): RunDto {
    const now = this.#now();
    const { id, chatId, position, startedAt } = this.run;
    const isOpen = status === RunStatus.Running || status === RunStatus.Waiting;
    const base = {
      id,
      chatId,
      position,
      startedAt,
      endedAt: isOpen ? null : now,
    };
    const run: RunDto =
      status === RunStatus.Failed
        ? { ...base, status, failureReason, failureCode }
        : { ...base, status };
    this.runs[this.runs.length - 1] = run;
    this.#updatedAt = now;
    return run;
  }

  accountMessage(
    text: string,
    delivery: MessageDelivery = MessageDelivery.Delivered,
    id?: string,
  ): AccountMessageDto {
    return this.#add({
      ...this.#itemBase(id),
      kind: ChatItemKind.Message,
      author: MessageAuthor.Account,
      text,
      delivery,
    });
  }

  agentMessage(
    text: string,
    status: MessageStatus = MessageStatus.Completed,
  ): AgentMessageDto {
    return this.#add({
      ...this.#itemBase(),
      kind: ChatItemKind.Message,
      author: MessageAuthor.Agent,
      text,
      status,
    });
  }

  action(title: string, status: ActionDto['status']): ActionDto {
    return this.#add({
      ...this.#itemBase(),
      kind: ChatItemKind.Action,
      title,
      status,
    });
  }

  approval(
    request: Pick<ApprovalDto, 'title' | 'description' | 'options'>,
  ): ApprovalDto {
    return this.#add({
      ...this.#itemBase(),
      kind: ChatItemKind.Approval,
      status: ApprovalStatus.Pending,
      ...request,
    });
  }

  questionForm(questions: QuestionDto[]): QuestionFormDto {
    return this.#add({
      ...this.#itemBase(),
      kind: ChatItemKind.QuestionForm,
      status: QuestionFormStatus.Pending,
      questions,
    });
  }

  sessionLost(): void {
    this.#add({ ...this.#itemBase(), kind: ChatItemKind.SessionLost });
  }

  workStopped(): void {
    this.#add({ ...this.#itemBase(), kind: ChatItemKind.WorkStopped });
  }

  /** Keeps the place of the item. */
  replace<T extends ChatItemDto>(item: T): T {
    const index = this.items.findIndex(({ id }) => id === item.id);
    this.items[index] = item;
    return item;
  }

  archive(): void {
    this.archivedAt ??= this.#now();
  }

  restore(): void {
    this.archivedAt = undefined;
  }

  markRead(position = Infinity): void {
    const latest = this.#latestAgentMessagePosition();
    this.readPosition = Math.max(this.readPosition, Math.min(position, latest));
  }

  /** From now on the chat uses the real time. */
  goLive(): void {
    this.#seedTime = null;
  }

  toDto(): ChatDto {
    return {
      id: this.id,
      agentId: this.agentId,
      title: this.title,
      latestRun: this.run,
      unknownMessageId:
        this.items.find(
          (item) =>
            item.runId === this.run.id &&
            item.kind === ChatItemKind.Message &&
            item.author === MessageAuthor.Account &&
            item.delivery === MessageDelivery.Unknown,
        )?.id ?? null,
      readPosition: this.readPosition,
      latestAgentMessagePosition: this.#latestAgentMessagePosition(),
      needsAnswer: this.pending.length > 0,
      needsAnswerPosition: this.pending[0]?.position ?? null,
      createdAt: this.#createdAt,
      updatedAt: this.#updatedAt,
      archivedAt: this.archivedAt,
    };
  }

  #latestAgentMessagePosition(): number {
    let latest = 0;
    for (const item of this.items) {
      if (
        item.kind !== ChatItemKind.Message ||
        item.author !== MessageAuthor.Agent
      )
        continue;
      if (item.status === MessageStatus.Streaming) break;
      latest = item.position;
    }
    return latest;
  }

  #itemBase(id: string = crypto.randomUUID()) {
    return {
      id,
      chatId: this.id,
      runId: this.run.id,
      position: this.#nextPosition++,
      createdAt: this.#now(),
    };
  }

  #add<T extends ChatItemDto>(item: T): T {
    this.items.push(item);
    return item;
  }

  #now(): string {
    if (this.#seedTime === null) return new Date().toISOString();
    this.#seedTime += ITEM_INTERVAL_MS;
    return new Date(Math.min(this.#seedTime, Date.now())).toISOString();
  }
}
