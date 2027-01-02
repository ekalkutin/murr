import { Subject } from 'rxjs';

import type { QuestionAnswerDto } from '@murr/contracts/daemon/chats';
import { RuntimeKind } from '@murr/contracts/server/machines';

import {
  AgentRuntime,
  AgentSession,
  type AgentEvent,
  type OpenSessionOptions,
} from '../application/ports/index.js';

export class FakeAgentSession extends AgentSession {
  public readonly events = new Subject<AgentEvent>();
  public readonly sent: string[] = [];
  public readonly answers: [approvalId: string, optionId: string][] = [];
  /** Сообщения, ответы на одобрения и вопросы в том порядке, в каком пришли. */
  public readonly received: unknown[] = [];
  public runtimeKind: RuntimeKind = RuntimeKind.Codex;
  public isFree = true;
  public lastActiveAt = 0;
  public isOutdated = false;
  public instructionsHash: string | null = null;
  public memoryHash: string | null = null;
  public isStopped = false;
  public isClosed = false;

  constructor(public readonly id: string) {
    super();
  }

  public async send(text: string): Promise<void> {
    this.sent.push(text);
    this.received.push(text);
  }

  public async stop(): Promise<void> {
    this.isStopped = true;
  }

  public answerApproval(approvalId: string, optionId: string): void {
    this.answers.push([approvalId, optionId]);
    this.received.push([approvalId, optionId]);
  }

  public answerQuestions(
    formId: string,
    answers: QuestionAnswerDto[] | null,
  ): void {
    this.received.push([formId, answers]);
  }

  public async close(): Promise<void> {
    this.isClosed = true;
  }
}

export class FakeAgentRuntime extends AgentRuntime {
  public readonly opened: Pick<OpenSessionOptions, 'agentId' | 'sessionId'>[] =
    [];
  /** Последней сессии. */
  public signal: AbortSignal | null = null;
  public readonly sessions: FakeAgentSession[] = [];
  /** Заменяет открытие сессии, например ошибкой. */
  public openWith:
    ((session: FakeAgentSession) => Promise<AgentSession>) | null = null;

  /** Пока не завершится, runtime обновляется. */
  public updated = Promise.resolve();

  public get session(): FakeAgentSession {
    const session = this.sessions.at(-1);
    if (!session) throw new Error('No session has been opened');
    return session;
  }

  public async open(options: OpenSessionOptions): Promise<AgentSession> {
    const { agentId, sessionId } = options;
    this.opened.push({ agentId, sessionId });
    this.signal = options.signal;
    const session = new FakeAgentSession(
      options.sessionId ?? `native-${this.sessions.length + 1}`,
    );
    session.instructionsHash = options.instructionsHash;
    session.memoryHash = options.memoryHash;
    if (this.openWith) return this.openWith(session);
    this.sessions.push(session);
    return session;
  }

  public async whenUpdated(_: string, signal: AbortSignal): Promise<void> {
    const aborted = Promise.withResolvers<never>();
    signal.addEventListener('abort', () => aborted.reject(signal.reason), {
      once: true,
    });
    await Promise.race([this.updated, aborted.promise]);
  }
}
