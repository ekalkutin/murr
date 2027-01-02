import { Logger } from '@nestjs/common';
import type { Subscription } from 'rxjs';

import {
  ApprovalStatus,
  ChatItemKind,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  RunFailureCode,
  RunStatus,
  type AccountMessageDto,
  type ChatItemDto,
  type MessageChunkDto,
  type QuestionAnswerDto,
  type RunDto,
} from '@murr/contracts/daemon/chats';

import { isWorking, type RunResult } from '../../domain/chat-rules.js';
import { createHistoryDigest } from '../../domain/history-digest.js';
import {
  AgentEventType,
  ChatsNotSaved,
  PermissionsTightened,
  RuntimeSessionNotFound,
  RuntimeUpdating,
  type AgentEvent,
  type AgentRuntime,
  type AgentSession,
  type ChatStore,
  type SavedSession,
} from '../ports/index.js';

import {
  closeAgentItems,
  closeForms,
  closeRun,
  settleChat,
} from './close-run.js';
import type { IdleSession } from './idle-sessions.js';
import { SaveQueue } from './save-queue.js';
import { settlesWithin } from './settles-within.js';

const SAVE_STREAM_INTERVAL_MS = 5000;
const STOP_TIMEOUT_MS = 10_000;
/** Больше, чем runtime даёт своим процессам, чтобы завершиться самим. */
const CLOSE_TIMEOUT_MS = 10_000;
const FORCED_CLOSE_TIMEOUT_MS = 2000;
const CONTINUE_PROMPT =
  'Your work was interrupted. Check what is already done and continue.';

type WithoutIdentity<Item> = Item extends unknown
  ? Omit<Item, 'id' | 'chatId' | 'runId' | 'position' | 'createdAt'>
  : never;
type ItemContent = WithoutIdentity<ChatItemDto>;

type Stream = { text: string; isSaved: boolean };

type ChatSessionOptions = Readonly<{
  chatId: string;
  store: ChatStore;
  runtime: AgentRuntime;
  onChunk: (chunk: MessageChunkDto) => void;
  /** Прошлые сессии чата: пока они не закрылись, новую не открываем. */
  previous: Promise<unknown>;
  onClosing: (session: ChatSession) => void;
}>;

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Ведёт сессию runtime одного чата и записывает всё, что в ней происходит. */
export class ChatSession {
  private readonly logger = new Logger('Chats');
  private opening: Promise<AgentSession> | null = null;
  private session: AgentSession | null = null;
  private subscription: Subscription | null = null;
  private deliveries: Promise<unknown>;
  private deliveryCount = 0;
  private lastActiveAt = Date.now();
  private closing: Promise<boolean> | null = null;
  /** Прежние сессии runtime: закрылись ли их процессы. */
  private readonly released: Promise<boolean>[] = [];
  private readonly unsaved = new SaveQueue((error) => {
    // База скоро освободится, агента из-за этого не останавливаем.
    if (!(error instanceof ChatsNotSaved && error.isBusy)) this.fail(error);
  });
  /** Срабатывает, когда ждать runtime больше нельзя. */
  private readonly forcedEnd = new AbortController();
  /** Срабатывает сразу при закрытии: обновления runtime больше не ждём. */
  private readonly ending = new AbortController();
  private isPassing = false;
  /** Id сессии можно сохранить: она уже получила выдержку, если та нужна. */
  private hasSent = false;
  private isIdSaved = false;
  /** Остановили, пока передавали сообщение: runtime мог ещё не начать работу. */
  private stopsAfterPassing = false;
  private stopTimer: NodeJS.Timeout | null = null;
  private streamTimer: NodeJS.Timeout | null = null;

  /** Незаконченные сообщения агента по id записи. */
  private readonly streams = new Map<string, Stream>();
  /** Id, которые выдал runtime, → id записей. */
  private readonly messages = new Map<string, string>();
  private readonly actions = new Map<string, string>();
  private readonly approvals = new Map<string, string>();
  private readonly forms = new Map<string, string>();

  constructor(private readonly options: ChatSessionOptions) {
    this.deliveries = options.previous;
  }

  public get chatId(): string {
    return this.options.chatId;
  }

  public get isOpen(): boolean {
    return !!this.session;
  }

  /** Свободная сессия, которую можно закрыть и потом продолжить. */
  public get idle(): IdleSession | null {
    const { session } = this;
    if (!session || this.isClosed || !this.canPause(session)) return null;

    return {
      runtimeKind: session.runtimeKind,
      idleMs: Date.now() - Math.max(this.lastActiveAt, session.lastActiveAt),
      close: () => this.release(),
    };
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
      if (run && isWorking(run)) await this.pass(session, CONTINUE_PROMPT);
    });
  }

  public async stop(): Promise<void> {
    this.stopsAfterPassing = this.isPassing;
    this.limitStopping();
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

  /** Возвращает, всё ли записано. */
  public saveUnsaved(): boolean {
    return this.unsaved.retry();
  }

  /** Чат удалён: записывать больше нечего. */
  public discard(): void {
    this.close();
    this.unsaved.clear();
  }

  public interrupt(): void {
    this.end({ status: RunStatus.Interrupted });
  }

  /**
   * Завершается, когда всё записано и закрыта эта сессия и прошлые. Возвращает,
   * завершил ли runtime процессы этой сессии.
   */
  public get closed(): Promise<boolean> {
    return this.closing ?? Promise.resolve(true);
  }

  private get isClosed(): boolean {
    return !!this.closing;
  }

  /** Сразу перестаёт слушать runtime. Что не успел записать, ещё запишет. */
  public close(): void {
    if (this.closing) return;
    this.ending.abort();
    this.subscription?.unsubscribe();
    for (const timer of [this.stopTimer, this.streamTimer])
      if (timer) clearTimeout(timer);

    this.closing = this.finishClosing();
    this.options.onClosing(this);
  }

  private async finishClosing(): Promise<boolean> {
    const closing = this.closeRuntime();
    let isSettled = await settlesWithin(closing, CLOSE_TIMEOUT_MS);
    if (!isSettled) {
      this.logger.warn('The runtime did not close in time, ending it');
      this.forcedEnd.abort();
      isSettled = await settlesWithin(closing, FORCED_CLOSE_TIMEOUT_MS);
    }
    await this.unsaved.whenEmpty();
    await this.options.previous;
    return isSettled && (await closing);
  }

  /** Возвращает, закрылись ли все сессии runtime без ошибки. */
  private async closeRuntime(): Promise<boolean> {
    // Об ошибке открытия уже сообщил тот, кто открывал.
    const session = await this.opening?.catch(() => null);
    const closed = [
      ...this.released,
      session ? this.closeSession(session) : true,
    ];
    return (await Promise.all(closed)).every(Boolean);
  }

  private async closeSession(session: AgentSession): Promise<boolean> {
    try {
      await session.close();
      return true;
    } catch (error) {
      this.logger.warn(`Could not close a session: ${reasonOf(error)}`);
      return false;
    }
  }

  private enqueue(work: (session: AgentSession) => Promise<unknown>): void {
    this.deliveryCount += 1;
    this.deliveries = this.deliveries.then(async () => {
      try {
        while (!this.isClosed && !(await this.tryWork(work)))
          await this.waitForUpdate();
      } catch (error) {
        this.fail(error);
      } finally {
        this.deliveryCount -= 1;
        this.lastActiveAt = Date.now();
      }
    });
  }

  /** Возвращает `false`, если помешало обновление runtime и нужно повторить. */
  private async tryWork(
    work: (session: AgentSession) => Promise<unknown>,
  ): Promise<boolean> {
    try {
      if (this.session?.isOutdated) await this.releaseOutdated(this.session);
      const session = await this.open();
      if (!this.isClosed) await work(session);
      return true;
    } catch (error) {
      if (!(error instanceof RuntimeUpdating)) throw error;
      this.release();
      return false;
    }
  }

  private async waitForUpdate(): Promise<void> {
    const { chatId, store, runtime } = this.options;
    const agentId = store.findChat(chatId)?.agentId;
    if (agentId && !this.isClosed)
      await runtime.whenUpdated(agentId, this.ending.signal);
  }

  private canPause(session: AgentSession): boolean {
    const { chatId, store } = this.options;
    const run = store.findLatestRun(chatId);
    return (
      session.isFree &&
      this.deliveryCount === 0 &&
      this.unsaved.isEmpty &&
      !!run &&
      !isWorking(run) &&
      !this.hasOpenApproval() &&
      store.listPendingForms(chatId).length === 0 &&
      store.listPendingMessages(chatId).length === 0
    );
  }

  /** Сессии runtime больше нет, но чат продолжит её со следующим сообщением. */
  private release(): void {
    this.subscription?.unsubscribe();
    if (this.session) this.released.push(this.closeSession(this.session));
    this.subscription = null;
    this.session = null;
    this.opening = null;
    this.hasSent = false;
    this.isIdSaved = false;
  }

  /** Вместе с сессией заканчивается и то, что агент оставил в фоне. */
  private async releaseOutdated(session: AgentSession): Promise<void> {
    const wasWorking = !session.isFree;
    this.release();
    if (!wasWorking) return;
    const { chatId, store } = this.options;
    await this.unsaved.add(() => {
      if (this.isClosed) return;
      store.write(() => {
        closeAgentItems(
          store,
          chatId,
          { status: RunStatus.Interrupted },
          (id) => this.streamedText(id),
        );
        this.recordNotice(ChatItemKind.WorkStopped);
      });
      this.streams.clear();
    });
  }

  private async open(): Promise<AgentSession> {
    if (this.session) return this.session;

    // Две сессии с одним id мешали бы друг другу.
    await Promise.all(this.released);
    // Пока ждали, работу могли остановить, и закрыть новую было бы некому.
    if (this.isClosed) throw new Error('The chat was closed');
    this.opening = this.openRuntime();
    const session = await this.opening;
    if (this.isClosed) return session;

    this.session = session;
    this.subscription = session.events.subscribe({
      next: (event) => this.receive(event),
      error: (error) => this.fail(error),
      complete: () => this.release(),
    });
    return session;
  }

  private async openRuntime(): Promise<AgentSession> {
    const { chatId, store, runtime } = this.options;
    const agentId = store.findChat(chatId)?.agentId;
    if (!agentId) throw new Error(`Chat ${chatId} does not exist`);

    const open = (known: SavedSession | null) =>
      runtime.open({
        agentId,
        sessionId: known?.id ?? null,
        instructionsHash: known?.instructionsHash ?? null,
        memoryHash: known?.memoryHash ?? null,
        signal: this.forcedEnd.signal,
      });
    const known = store.findRuntimeSession(chatId);
    // Агент работал, но id его сессии не успели сохранить.
    const isForgotten =
      !known && !store.needsDigest(chatId) && store.hasAgentItems(chatId);
    if (!isForgotten)
      try {
        return await open(known);
      } catch (error) {
        const isLost = known && error instanceof RuntimeSessionNotFound;
        if (!isLost || this.isClosed) throw error;
      }

    await this.unsaved.add(() => {
      if (!this.isClosed) store.write(() => this.recordLostSession());
    });
    if (this.isClosed) throw new Error('The chat was closed');
    return open(null);
  }

  private recordLostSession(): void {
    const { chatId, store } = this.options;
    store.forgetRuntimeSession(chatId);
    this.recordNotice(ChatItemKind.SessionLost);
  }

  /** Вызывается внутри `store.write()`. */
  private recordNotice(
    kind: typeof ChatItemKind.SessionLost | typeof ChatItemKind.WorkStopped,
  ): void {
    const { chatId, store } = this.options;
    store.addItem({
      kind,
      id: crypto.randomUUID(),
      chatId,
      runId: this.latestRun().id,
      createdAt: new Date().toISOString(),
    });
  }

  private async sendPending(session: AgentSession): Promise<void> {
    const { chatId, store } = this.options;

    for (const { message } of store.listPendingMessages(chatId)) {
      let isMarked = false;
      await this.unsaved.add(() => {
        isMarked = !this.isClosed && this.markSending(message.id);
      });
      if (this.isClosed || this.hasOpenApproval()) return;
      if (!isMarked) continue;

      try {
        await this.pass(session, message.text, () =>
          this.saveDelivery(message.id, MessageDelivery.Delivered),
        );
      } catch (error) {
        // Агент его точно не получил, поэтому повторить можно без спроса.
        if (error instanceof RuntimeUpdating && !this.isClosed)
          await this.unsaved.add(() =>
            store.write(() =>
              this.saveDelivery(message.id, MessageDelivery.Pending),
            ),
          );
        throw error;
      }
      if (this.isClosed) return;
    }
  }

  /** Вызывается внутри `store.write()`. */
  private saveDelivery(messageId: string, delivery: MessageDelivery): void {
    const { store } = this.options;
    const message = store.findItem(messageId) as AccountMessageDto;
    store.saveItem({ ...message, delivery });
  }

  /**
   * Отмечает до отправки: повтор мог бы дважды выполнить одну просьбу. Возвращает
   * `false`, если отправлять не нужно: пока передавали прошлое сообщение, это
   * могла отменить остановка или задержать новое одобрение.
   */
  private markSending(messageId: string): boolean {
    const { chatId, store } = this.options;
    const pending = store
      .listPendingMessages(chatId)
      .find(({ message }) => message.id === messageId);
    if (!pending || pending.isSending || this.hasOpenApproval()) return false;

    store.write(() => {
      const { message } = pending;
      const runId = this.startRunIfIdle();
      if (runId !== message.runId) store.saveItem({ ...message, runId });
      store.markSending(messageId);
    });
    return true;
  }

  /** `onPassed` вызывается внутри `store.write()`. */
  private async pass(
    session: AgentSession,
    text: string,
    onPassed = () => {},
  ): Promise<void> {
    const { chatId, store } = this.options;
    const digest = store.needsDigest(chatId) ? this.createDigest() : null;

    this.isPassing = true;
    this.hasSent = true;
    try {
      await session.send(digest ? `${digest}\n\n${text}` : text);
    } finally {
      this.isPassing = false;
    }
    if (this.isClosed) return;

    await this.unsaved.add(() =>
      store.write(() => {
        onPassed();
        store.saveRuntimeSession(chatId, session);
      }),
    );
    this.isIdSaved = true;
    if (this.stopsAfterPassing && !this.isClosed) await this.stop();
  }

  private createDigest(): string | null {
    const { chatId, store } = this.options;
    const { items, isComplete } = store.listHistory(chatId);
    return createHistoryDigest(items, { isComplete });
  }

  /** Если runtime не останавливается сам, закрывает сессию. */
  private limitStopping(): void {
    const { id } = this.latestRun();
    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.stopTimer = setTimeout(() => {
      const run = this.latestRun();
      if (run.id !== id || !isWorking(run)) return;
      this.logger.warn('The agent did not stop in time, closing its session');
      this.end({ status: RunStatus.Cancelled });
    }, STOP_TIMEOUT_MS);
    this.stopTimer.unref();
  }

  private hasOpenApproval(): boolean {
    const { chatId, store } = this.options;
    return store
      .listOpenItems(chatId)
      .some(({ kind }) => kind === ChatItemKind.Approval);
  }

  private receive(event: AgentEvent): void {
    if (this.isClosed) return;
    this.lastActiveAt = Date.now();
    void this.unsaved.add(() => {
      this.saveSessionId();
      this.record(event);
    });
  }

  /**
   * Передача может оборваться уже после того, как агент начал работать. Сессию,
   * которая ничего не получила, не сохраняем: её мог не сохранить и runtime.
   */
  private saveSessionId(): void {
    if (!this.session || !this.hasSent || this.isIdSaved) return;
    this.saveSession();
    this.isIdSaved = true;
  }

  private saveSession(): void {
    const { chatId, store } = this.options;
    const { session } = this;
    if (session) store.write(() => store.saveRuntimeSession(chatId, session));
  }

  /** Может повториться, поэтому меняет состояние в памяти только после записи. */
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
      case AgentEventType.InstructionsForgotten:
        return this.saveSession();
    }
  }

  /** Возвращает id текущего run. Вызывается внутри `store.write()`. */
  private startRunIfIdle(): string {
    const { chatId, store } = this.options;
    const latestRun = this.latestRun();
    return isWorking(latestRun) ? latestRun.id : store.addRun(chatId).id;
  }

  private latestRun(): RunDto {
    const { chatId, store } = this.options;
    const run = store.findLatestRun(chatId);
    if (!run) throw new Error(`Chat ${chatId} does not exist`);
    return run;
  }

  private setRunStatus(
    status: typeof RunStatus.Running | typeof RunStatus.Waiting,
  ): void {
    const { store } = this.options;
    const latestRun = this.latestRun();
    if (!isWorking(latestRun)) return;

    const { id, chatId, position, startedAt } = latestRun;
    store.write(() =>
      store.saveRun({
        id,
        chatId,
        position,
        startedAt,
        endedAt: null,
        status,
      }),
    );
  }

  /** Ещё не переданные сообщения ждут своей очереди и начнут новый run. */
  private finishRun(result: RunResult): void {
    this.options.store.write(() => this.closeCurrentRun(result));
    this.streams.clear();
  }

  private closeCurrentRun(result: RunResult): void {
    const latestRun = this.latestRun();
    if (isWorking(latestRun))
      closeRun(this.options.store, latestRun, result, {
        readStreamedText: (messageId) => this.streamedText(messageId),
        isSessionOpen: true,
      });
  }

  private appendToMessage(runtimeId: string, text: string): void {
    const { chatId, onChunk } = this.options;
    const messageId = this.messages.get(runtimeId);
    const stream = messageId && this.streams.get(messageId);
    if (stream) {
      const offset = stream.text.length;
      stream.text += text;
      stream.isSaved = false;
      this.saveStreamsLater();
      onChunk({ chatId, messageId, offset, text });
      return;
    }
    if (this.findOwnItem(messageId)) return;

    this.saveItem(this.messages, runtimeId, {
      kind: ChatItemKind.Message,
      author: MessageAuthor.Agent,
      status: MessageStatus.Streaming,
      text,
    });
    this.streams.set(this.messages.get(runtimeId)!, { text, isSaved: true });
  }

  private saveStreamsLater(): void {
    if (this.streamTimer) return;
    this.streamTimer = setTimeout(() => {
      this.streamTimer = null;
      this.saveStreams();
    }, SAVE_STREAM_INTERVAL_MS);
    this.streamTimer.unref();
  }

  private saveStreams(): void {
    const { store } = this.options;
    const unsaved = [...this.streams].filter(([, { isSaved }]) => !isSaved);
    if (!unsaved.length) return;
    try {
      store.write(() => {
        for (const [messageId, { text }] of unsaved)
          store.saveStreamedText(messageId, text);
      });
      for (const [, stream] of unsaved) stream.isSaved = true;
    } catch (error) {
      this.logger.warn(`Could not save a part of a reply: ${reasonOf(error)}`);
      this.saveStreamsLater();
    }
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

  /** Id из прошлого run runtime мог выдать ещё раз, это уже другая запись. */
  private findOwnItem(id: string | undefined): ChatItemDto | null {
    const item = id ? this.options.store.findItem(id) : null;
    return item?.runId === this.latestRun().id ? item : null;
  }

  private saveItem(
    ids: Map<string, string>,
    runtimeId: string,
    content: ItemContent,
  ): void {
    const { chatId, store } = this.options;
    const latestRun = this.latestRun();
    const known = this.findOwnItem(ids.get(runtimeId));
    if (known) {
      // Опоздавшее не меняет то, что уже закончилось вместе с run.
      if (isWorking(latestRun))
        store.write(() =>
          store.saveItem({ ...known, ...content } as ChatItemDto),
        );
      return;
    }

    const id = crypto.randomUUID();
    store.write(() =>
      store.addItem({
        ...content,
        id,
        chatId,
        runId: latestRun.id,
        createdAt: new Date().toISOString(),
      }),
    );
    ids.set(runtimeId, id);
  }

  private fail(error: unknown): void {
    // Ошибку вызвала остановка, а run с ошибкой агенту предложили бы продолжить.
    if (this.stopsAfterPassing) {
      this.logger.warn(`The agent was stopped: ${reasonOf(error)}`);
      return this.end({ status: RunStatus.Cancelled });
    }
    if (error instanceof PermissionsTightened) {
      this.logger.warn(error.message);
      return this.end({
        status: RunStatus.Failed,
        failureReason: null,
        failureCode: RunFailureCode.PermissionsTightened,
      });
    }
    this.end({ status: RunStatus.Failed, failureReason: reasonOf(error) });
  }

  /**
   * Закрывает сессию и run. Итог записывает последним, после всего, что ещё не
   * удалось записать, и до этого новую сессию чата не открывают.
   */
  private end(result: RunResult): void {
    if (this.isClosed) return;
    const { chatId, store } = this.options;
    const wasWorking = !this.session?.isFree;
    this.close();
    void this.unsaved.add(
      () =>
        store.write(() => {
          // Основной run уже закончился: без записи субагент пропал бы молча.
          const isSilent =
            'failureCode' in result &&
            wasWorking &&
            !isWorking(this.latestRun());
          settleChat(store, chatId, result, (id) => this.streamedText(id));
          if (isSilent) this.recordNotice(ChatItemKind.WorkStopped);
        }),
      { isRequired: true },
    );
  }
}
