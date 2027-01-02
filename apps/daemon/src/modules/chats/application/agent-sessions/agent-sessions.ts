import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import type { MessageChunkDto } from '@murr/contracts/daemon/chats';

import { AgentRuntime, ChatStore } from '../ports/index.js';

import { ChatSession } from './chat-session.js';
import { findExcessive } from './idle-sessions.js';
import { settlesWithin } from './settles-within.js';

const SHUTDOWN_TIMEOUT_MS = 15_000;
const IDLE_CHECK_MS = 30_000;

/** Открытые сессии runtime, не больше одной на чат. */
@Injectable()
export class AgentSessions {
  public readonly chunks = new Subject<MessageChunkDto>();
  private readonly logger = new Logger('Chats');
  private readonly sessions = new Map<string, ChatSession>();
  /** Ещё не закрылись или не всё записали. */
  private readonly closing = new Set<ChatSession>();
  /** Чаты, процессы которых runtime так и не завершил. */
  private readonly withProcessesLeft = new Set<string>();

  private readonly idleTimer: NodeJS.Timeout;

  constructor(
    private readonly store: ChatStore,
    private readonly runtime: AgentRuntime,
  ) {
    this.idleTimer = setInterval(() => this.closeIdle(), IDLE_CHECK_MS).unref();
  }

  public find(chatId: string): ChatSession | undefined {
    return this.sessions.get(chatId);
  }

  public findOrCreate(chatId: string): ChatSession {
    const existing = this.sessions.get(chatId);
    if (existing) return existing;

    const previous = [...this.closing].filter(
      (session) => session.chatId === chatId,
    );
    const session = new ChatSession({
      chatId,
      store: this.store,
      runtime: this.runtime,
      onChunk: (chunk) => this.chunks.next(chunk),
      previous: Promise.all(previous.map(({ closed }) => closed)),
      onClosing: (closingSession) => this.forget(closingSession),
    });
    this.sessions.set(chatId, session);
    return session;
  }

  /** Всё, что агенты успели написать в незаконченных сообщениях. */
  public streamedMessages(): MessageChunkDto[] {
    return [...this.sessions.values()].flatMap((session) =>
      session.streamedMessages(),
    );
  }

  /** Пробует записать то, что раньше не удалось. */
  public saveUnsaved(): void {
    for (const session of this.all()) if (!session.saveUnsaved()) return;
  }

  /**
   * Закрывает сессии чатов, которых больше нет в хранилище. Возвращает, завершил
   * ли runtime все их процессы, в том числе от прошлых сессий.
   */
  public async discardDeleted(): Promise<boolean> {
    const deleted = this.all().filter(
      ({ chatId }) => !this.store.hasChat(chatId),
    );
    for (const session of deleted) session.discard();
    await Promise.all(deleted.map(({ closed }) => closed));

    return [...this.withProcessesLeft].every((chatId) =>
      this.store.hasChat(chatId),
    );
  }

  /** Чатов больше нет: закрывает все сессии и ничего не записывает. */
  public async discardAll(): Promise<void> {
    clearInterval(this.idleTimer);
    const sessions = this.all();
    for (const session of sessions) session.discard();
    await Promise.all(sessions.map(({ closed }) => closed));
  }

  /** Записывает всё, что успели агенты, прерывает их run и закрывает сессии. */
  public async shutDown(): Promise<void> {
    clearInterval(this.idleTimer);
    for (const session of this.sessions.values()) session.interrupt();

    const closed = Promise.all([...this.closing].map(({ closed }) => closed));
    if (!(await settlesWithin(closed, SHUTDOWN_TIMEOUT_MS)))
      this.logger.warn('Some chats were not saved or closed in time');
  }

  private closeIdle(): void {
    try {
      const idle = [...this.sessions.values()].flatMap(
        ({ idle }) => idle ?? [],
      );
      for (const session of findExcessive(idle)) session.close();
    } catch (error) {
      this.logger.warn(`Could not close idle sessions: ${error}`);
    }
  }

  private all(): ChatSession[] {
    return [...this.sessions.values(), ...this.closing];
  }

  private forget(session: ChatSession): void {
    this.sessions.delete(session.chatId);
    this.closing.add(session);
    void session.closed.then((areProcessesEnded) => {
      if (!areProcessesEnded) this.withProcessesLeft.add(session.chatId);
      this.closing.delete(session);
    });
  }
}
