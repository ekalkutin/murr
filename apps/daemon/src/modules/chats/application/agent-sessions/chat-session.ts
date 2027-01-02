import { Logger } from '@nestjs/common';
import type { Subscription } from 'rxjs';

import {
  ApprovalStatus,
  ChatItemKind,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  RunStatus,
  type AccountMessageDto,
  type ChatDto,
  type ChatItemDto,
  type MessageChunkDto,
  type QuestionAnswerDto,
} from '@murr/contracts/daemon/chats';

import { isWorking, type RunResult } from '../../domain/chat-rules.js';
import {
  AgentEventType,
  type AgentEvent,
  type AgentRuntime,
  type AgentSession,
  type ChatStore,
} from '../ports/index.js';

import { closeForms, closeRun, giveUpDelivery } from './close-run.js';

const SAVE_STREAM_INTERVAL_MS = 5000;
const CONTINUE_PROMPT =
  'Your work was interrupted. Check what is already done and continue.';

type WithoutIdentity<Item> = Item extends unknown
  ? Omit<Item, 'id' | 'chatId' | 'runId' | 'position' | 'createdAt'>
  : never;
type ItemContent = WithoutIdentity<ChatItemDto>;

type Stream = { text: string; savedAt: number };

type ChatSessionOptions = Readonly<{
  chatId: string;
  store: ChatStore;
  runtime: AgentRuntime;
  onChunk: (chunk: MessageChunkDto) => void;
  /** Прошлая сессия чата: пока она не закрылась, новую не открываем. */
  previous: Promise<void> | undefined;
  onClosing: (closing: Promise<void>) => void;
}>;

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Ведёт сессию runtime одного чата и записывает всё, что в ней происходит. */
export class ChatSession {
  private readonly logger = new Logger('Chats');
  private opening: Promise<AgentSession> | null = null;
  private session: AgentSession | null = null;
  private subscription: Subscription | null = null;
  private deliveries: Promise<void>;
  private closing: Promise<void> | null = null;

  /** Незаконченные сообщения агента по id записи. */
  private readonly streams = new Map<string, Stream>();
  /** Id, которые выдал runtime, → id записей. */
  private readonly messages = new Map<string, string>();
  private readonly actions = new Map<string, string>();
  private readonly approvals = new Map<string, string>();
  private readonly forms = new Map<string, string>();

  constructor(private readonly options: ChatSessionOptions) {
    this.deliveries = options.previous ?? Promise.resolve();
  }

  public get isOpen(): boolean {
    return !!this.session;
  }

  /**
   * Передаёт runtime сообщения, которые он ещё не получал. Пока открыто
   * одобрение, они ждут: вызовите снова, когда оно закроется.
   */
  public deliver(): void {
    this.enqueue((session) => this.sendPending(session));
  }

  public continue(runId: string): void {
    this.enqueue(async (session) => {
      const run = this.options.store.findRun(runId);
      if (run && isWorking(run)) await session.send(CONTINUE_PROMPT);
    });
  }

  public async stop(): Promise<void> {
    try {
      await this.session?.stop();
    } catch (error) {
      this.logger.warn(`Could not stop the agent: ${reasonOf(error)}`);
      this.end({ status: RunStatus.Cancelled });
    }
  }

  public answerApproval(itemId: string, optionId: string): void {
    const approval = [...this.approvals].find(([, id]) => id === itemId);
    try {
      if (approval) this.session?.answerApproval(approval[0], optionId);
    } catch (error) {
      this.fail(error);
    }
  }

  /** `null` пропускает вопросы. */
  public answerQuestions(
    itemId: string,
    answers: QuestionAnswerDto[] | null,
  ): void {
    const form = [...this.forms].find(([, id]) => id === itemId);
    try {
      if (form) this.session?.answerQuestions(form[0], answers);
    } catch (error) {
      this.fail(error);
    }
  }

  public streamedText(messageId: string): string | undefined {
    return this.streams.get(messageId)?.text;
  }

  public streamedMessages(): MessageChunkDto[] {
    const { chatId } = this.options;
    return [...this.streams].map(([messageId, { text }]) => ({
      chatId,
      messageId,
      offset: 0,
      text,
    }));
  }

  /** Сразу перестаёт записывать, затем ждёт, пока закроется runtime. */
  public close(): Promise<void> {
    if (!this.closing) {
      this.closing = this.closeRuntime();
      this.options.onClosing(this.closing);
    }
    return this.closing;
  }

  private get isClosed(): boolean {
    return !!this.closing;
  }

  private async closeRuntime(): Promise<void> {
    this.subscription?.unsubscribe();
    // Об ошибке открытия уже сообщил тот, кто открывал.
    const session = await this.opening?.catch(() => null);
    try {
      await session?.close();
    } catch (error) {
      this.logger.warn(`Could not close a session: ${reasonOf(error)}`);
    }
  }

  private enqueue(work: (session: AgentSession) => Promise<unknown>): void {
    this.deliveries = this.deliveries.then(async () => {
      if (this.isClosed) return;
      try {
        const session = await this.open();
        if (!this.isClosed) await work(session);
      } catch (error) {
        this.fail(error);
      }
    });
  }

  private async open(): Promise<AgentSession> {
    if (this.session) return this.session;

    const { chatId, store, runtime } = this.options;
    const { agentId } = this.findChat();
    this.opening = runtime.open({
      agentId,
      sessionId: store.findRuntimeSessionId(chatId),
    });
    const session = await this.opening;
    if (this.isClosed) return session;

    store.write(() => store.saveRuntimeSessionId(chatId, session.id));
    this.session = session;
    this.subscription = session.events.subscribe({
      next: (event) => this.receive(event),
      error: (error) => this.fail(error),
      complete: () => this.fail(new Error('The runtime closed the session')),
    });
    return session;
  }

  private async sendPending(session: AgentSession): Promise<void> {
    const { chatId, store } = this.options;

    for (const { message, isSending } of store.listPendingMessages(chatId)) {
      if (this.isClosed || this.hasOpenApproval()) return;
      // Остановка могла отменить отправку, пока передавали прошлое сообщение.
      const isStillPending =
        this.findDelivery(message.id) === MessageDelivery.Pending;
      if (isSending || !isStillPending) continue;

      // До отправки: повтор мог бы дважды выполнить одну просьбу.
      store.write(() => {
        const runId = this.startRunIfIdle();
        if (runId !== message.runId) store.saveItem({ ...message, runId });
        store.markSending(message.id);
      });
      await session.send(message.text);
      if (this.isClosed) return;
      store.write(() => {
        const sent = store.findItem(message.id) as AccountMessageDto;
        store.saveItem({ ...sent, delivery: MessageDelivery.Delivered });
      });
    }
  }

  private hasOpenApproval(): boolean {
    const { chatId, store } = this.options;
    return store
      .listOpenItems(chatId)
      .some(({ kind }) => kind === ChatItemKind.Approval);
  }

  private findDelivery(messageId: string): MessageDelivery | null {
    const item = this.options.store.findItem(messageId);
    return item && 'delivery' in item ? item.delivery : null;
  }

  private receive(event: AgentEvent): void {
    if (this.isClosed) return;
    try {
      this.record(event);
    } catch (error) {
      this.logger.error(`Could not save a chat: ${reasonOf(error)}`);
      this.fail(error);
    }
  }

  private record(event: AgentEvent): void {
    const { store } = this.options;

    switch (event.type) {
      case AgentEventType.RunStarted:
        store.write(() => this.startRunIfIdle());
        return;
      case AgentEventType.RunWaiting:
        return this.setRunStatus(RunStatus.Waiting);
      case AgentEventType.RunResumed:
        return this.setRunStatus(RunStatus.Running);
      case AgentEventType.RunFinished:
        this.finishRun(event.result);
        return this.deliver();
      case AgentEventType.MessageChunk:
        return this.appendToMessage(event.messageId, event.text);
      case AgentEventType.Message:
        return this.completeMessage(event.messageId, event.text);
      case AgentEventType.Action: {
        const { actionId, title, status } = event;
        return this.saveItem(this.actions, actionId, {
          kind: ChatItemKind.Action,
          title,
          status,
        });
      }
      case AgentEventType.ApprovalRequested: {
        const { approvalId, title, description, options } = event;
        return this.saveItem(this.approvals, approvalId, {
          kind: ChatItemKind.Approval,
          status: ApprovalStatus.Pending,
          title,
          description,
          options,
        });
      }
      case AgentEventType.ApprovalClosed:
        this.expireApproval(event.approvalId);
        return this.deliver();
      case AgentEventType.QuestionsAsked:
        return this.saveItem(this.forms, event.formId, {
          kind: ChatItemKind.QuestionForm,
          status: QuestionFormStatus.Pending,
          questions: event.questions,
        });
      case AgentEventType.QuestionsClosed:
        return this.expireForm(event.formId);
    }
  }

  /** Возвращает id текущего run. Вызывается внутри `store.write()`. */
  private startRunIfIdle(): string {
    const { chatId, store } = this.options;
    const { latestRun } = this.findChat();
    return isWorking(latestRun) ? latestRun.id : store.addRun(chatId).id;
  }

  private findChat(): ChatDto {
    const { chatId, store } = this.options;
    const chat = store.findChat(chatId);
    if (!chat) throw new Error(`Chat ${chatId} does not exist`);
    return chat;
  }

  private setRunStatus(
    status: typeof RunStatus.Running | typeof RunStatus.Waiting,
  ): void {
    const { store } = this.options;
    const { latestRun } = this.findChat();
    if (!isWorking(latestRun)) return;

    const { id, chatId, position } = latestRun;
    store.write(() => store.saveRun({ id, chatId, position, status }));
  }

  /** Ещё не переданные сообщения ждут своей очереди и начнут новый run. */
  private finishRun(result: RunResult): void {
    this.options.store.write(() => this.closeCurrentRun(result));
    this.streams.clear();
  }

  private closeCurrentRun(result: RunResult): void {
    const { latestRun } = this.findChat();
    if (isWorking(latestRun))
      closeRun(this.options.store, latestRun, result, (messageId) =>
        this.streamedText(messageId),
      );
  }

  private appendToMessage(runtimeId: string, text: string): void {
    const { chatId, store, onChunk } = this.options;
    const messageId = this.messages.get(runtimeId);
    if (!messageId) {
      this.saveItem(this.messages, runtimeId, {
        kind: ChatItemKind.Message,
        author: MessageAuthor.Agent,
        status: MessageStatus.Streaming,
        text,
      });
      this.streams.set(this.messages.get(runtimeId)!, {
        text,
        savedAt: Date.now(),
      });
      return;
    }

    const stream = this.streams.get(messageId);
    if (!stream) return;
    const offset = stream.text.length;
    stream.text += text;
    onChunk({ chatId, messageId, offset, text });

    if (Date.now() - stream.savedAt < SAVE_STREAM_INTERVAL_MS) return;
    store.write(() => store.saveStreamedText(messageId, stream.text));
    stream.savedAt = Date.now();
  }

  private completeMessage(runtimeId: string, text: string): void {
    this.saveItem(this.messages, runtimeId, {
      kind: ChatItemKind.Message,
      author: MessageAuthor.Agent,
      status: MessageStatus.Completed,
      text,
    });
    this.streams.delete(this.messages.get(runtimeId)!);
  }

  private expireApproval(runtimeId: string): void {
    const { store } = this.options;
    const itemId = this.approvals.get(runtimeId);
    if (!itemId) return;

    store.write(() => {
      const item = store.findItem(itemId);
      if (
        item?.kind === ChatItemKind.Approval &&
        item.status === ApprovalStatus.Pending
      )
        store.saveItem({ ...item, status: ApprovalStatus.Expired });
    });
  }

  private expireForm(runtimeId: string): void {
    const { chatId, store } = this.options;
    const itemId = this.forms.get(runtimeId);
    store.write(() =>
      closeForms(
        store,
        store.listPendingForms(chatId).filter(({ id }) => id === itemId),
        QuestionFormStatus.Expired,
      ),
    );
  }

  private saveItem(
    ids: Map<string, string>,
    runtimeId: string,
    content: ItemContent,
  ): void {
    const { chatId, store } = this.options;
    const knownId = ids.get(runtimeId);
    const id = knownId ?? crypto.randomUUID();

    store.write(() => {
      const known = knownId ? store.findItem(knownId) : null;
      if (known) store.saveItem({ ...known, ...content } as ChatItemDto);
      else
        store.addItem({
          ...content,
          id,
          chatId,
          runId: this.findChat().latestRun.id,
          createdAt: new Date().toISOString(),
        });
    });
    ids.set(runtimeId, id);
  }

  private fail(error: unknown): void {
    this.end({ status: RunStatus.Failed, failureReason: reasonOf(error) });
  }

  /** Заканчивает run и сессию: больше ничего не отправит и не запишет. */
  private end(result: RunResult): void {
    if (this.isClosed) return;
    const { chatId, store } = this.options;
    try {
      store.write(() => {
        giveUpDelivery(store, store.listPendingMessages(chatId));
        this.closeCurrentRun(result);
        closeForms(
          store,
          store.listPendingForms(chatId),
          QuestionFormStatus.Expired,
        );
      });
    } catch (error) {
      this.logger.error(`Could not save a chat: ${reasonOf(error)}`);
    }
    void this.close();
  }
}
