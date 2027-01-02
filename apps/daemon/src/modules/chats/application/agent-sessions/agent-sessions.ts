import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

import type { MessageChunkDto } from '@murr/contracts/daemon/chats';

import { AgentRuntime, ChatStore } from '../ports/index.js';

import { ChatSession } from './chat-session.js';

/** Открытые сессии runtime, не больше одной на чат. */
@Injectable()
export class AgentSessions {
  public readonly chunks = new Subject<MessageChunkDto>();
  private readonly sessions = new Map<string, ChatSession>();
  private readonly closing = new Map<string, Promise<void>>();

  constructor(
    private readonly store: ChatStore,
    private readonly runtime: AgentRuntime,
  ) {}

  public find(chatId: string): ChatSession | undefined {
    return this.sessions.get(chatId);
  }

  public findOrCreate(chatId: string): ChatSession {
    const existing = this.sessions.get(chatId);
    if (existing) return existing;

    const session = new ChatSession({
      chatId,
      store: this.store,
      runtime: this.runtime,
      onChunk: (chunk) => this.chunks.next(chunk),
      previous: this.closing.get(chatId),
      onClosing: (closing) => this.forget(chatId, closing),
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

  /** После вызова закрытые сессии ничего не записывают. */
  public async close(chatIds: readonly string[]): Promise<void> {
    for (const chatId of chatIds) void this.find(chatId)?.close();
    await Promise.all(chatIds.map((chatId) => this.closing.get(chatId)));
  }

  public async closeAll(): Promise<void> {
    await this.close([...this.sessions.keys(), ...this.closing.keys()]);
  }

  private forget(chatId: string, closing: Promise<void>): void {
    this.sessions.delete(chatId);
    this.closing.set(chatId, closing);
    void closing.then(() => {
      if (this.closing.get(chatId) === closing) this.closing.delete(chatId);
    });
  }
}
