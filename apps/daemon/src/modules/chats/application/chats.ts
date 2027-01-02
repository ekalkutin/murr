import { setTimeout as wait } from 'node:timers/promises';

import { Injectable, Logger } from '@nestjs/common';
import { Subject, takeUntil, type Observable } from 'rxjs';

import type { ChatEventDto } from '@murr/contracts/daemon/chats';

import { ChatsUnavailable } from './exceptions/index.js';
import { openChats, type OpenChats } from './open-chats.js';
import {
  AgentFolder,
  AgentMemory,
  AgentRuntime,
  AgentSkills,
  ChatStorage,
  MachineMcpServers,
  type AcquiredLock,
} from './ports/index.js';

const RETRY_MS = 60_000;

type Deletion = Readonly<{
  cancellation: AbortController;
  done: Promise<boolean>;
}>;

type Current = OpenChats & Readonly<{ closed: Subject<void> }>;

/**
 * Чаты машины, которая сейчас привязана. Ошибка чатов daemon не останавливает:
 * он остаётся в сети, а клиенты узнают причину.
 */
@Injectable()
export class Chats {
  private readonly logger = new Logger('Chats');
  private current: Current | null = null;
  private problem: unknown = null;
  /** Завершается, когда чаты готовы или стало ясно, что их не открыть. */
  private opened: Promise<void> = Promise.resolve();
  private closing = new AbortController();
  private readonly deletions = new Map<string, Deletion>();

  constructor(
    private readonly storage: ChatStorage,
    private readonly runtime: AgentRuntime,
    private readonly folder: AgentFolder,
    private readonly memory: AgentMemory,
    private readonly skills: AgentSkills,
    private readonly mcpServers: MachineMcpServers,
  ) {}

  /** Не ждёт, пока чаты будут готовы: на полном диске это может быть нескоро. */
  public open(machineId: string, lock: AcquiredLock): void {
    this.closing = new AbortController();
    this.opened = this.start(machineId, lock);
  }

  /**
   * Одно соединение клиента, через что бы он ни подключился. Принимает команды,
   * ещё не проверенные, и отдаёт события. Если чаты закрылись, заканчивается.
   */
  public connect(commands: Observable<unknown>): Observable<ChatEventDto> {
    if (!this.current?.startChats.isReady)
      throw new ChatsUnavailable(this.problem);

    return this.current.connectClient
      .execute(commands)
      .pipe(takeUntil(this.current.closed));
  }

  /**
   * Только для агента, про которого сервер прямо сказал, что он удалён. Повторяет,
   * пока не получится. Возвращает `false`, если сейчас удалить всё нельзя:
   * остались процессы агента или чаты закрыты.
   */
  public deleteAgent(agentId: string): Promise<boolean> {
    const running = this.deletions.get(agentId);
    if (running && !running.cancellation.signal.aborted) return running.done;

    const cancellation = new AbortController();
    const signal = AbortSignal.any([this.closing.signal, cancellation.signal]);
    const done = Promise.resolve(running?.done)
      .then(() => this.deleteUntilDone(agentId, signal))
      .finally(() => {
        if (this.deletions.get(agentId)?.done === done)
          this.deletions.delete(agentId);
      });
    this.deletions.set(agentId, { cancellation, done });
    return done;
  }

  /**
   * Базу сервера могли восстановить из копии, в которой удалённые агенты ещё
   * есть. Их прежние чаты не вернутся, но можно начать новые. Удаление, которое
   * ещё не закончилось, останавливает: оно стёрло бы папку живого агента.
   */
  public async restoreAgents(agentIds: string[]): Promise<void> {
    await this.opened;
    for (const id of agentIds) {
      const deletion = this.deletions.get(id);
      deletion?.cancellation.abort(new Error(`Agent ${id} is alive again`));
      await deletion?.done;
      // Пока ждали, его могли удалить ещё раз.
      if (!this.deletions.has(id)) this.current?.restoreAgent.execute(id);
    }
  }

  /** Записывает всё, что успели агенты, и прерывает их работу. */
  public async close(): Promise<void> {
    await this.shutDown((chats) => chats.shutDownChats.execute());
  }

  /**
   * Для машины, которая заменила эту. Чаты прежней удалит, но только если на
   * диске всё ещё они: вместе с привязкой могли вернуть из копии и чаты.
   */
  public async reopen(machineId: string, lock: AcquiredLock): Promise<void> {
    await this.shutDown((chats) => chats.shutDownChats.discard());
    this.open(machineId, lock);
  }

  /**
   * Только для машины, про которую сервер прямо сказал, что её отвязали. Если
   * бросает ошибку, чаты могли остаться.
   */
  public async deleteAll(lock: AcquiredLock): Promise<void> {
    await this.shutDown((chats) => chats.shutDownChats.discard());
    this.storage.delete(lock);
  }

  private async start(machineId: string, lock: AcquiredLock): Promise<void> {
    const { signal } = this.closing;
    try {
      const store = this.storage.open(machineId, lock);
      const chats = openChats(
        store,
        this.runtime,
        this.memory,
        this.skills,
        this.mcpServers,
      );
      this.current = { ...chats, closed: new Subject() };
      this.problem = null;
      await chats.startChats.execute();
    } catch (problem) {
      if (signal.aborted) return;
      this.problem = problem;
      this.logger.error(
        `Chats are not available: ${problem instanceof Error ? problem.message : problem}`,
      );
      this.current?.store.close();
      this.current = null;
    }
  }

  private async shutDown(
    stop: (chats: OpenChats) => Promise<void>,
  ): Promise<void> {
    this.closing.abort();
    const { current } = this;
    if (!current) return;

    current.closed.next();
    await stop(current);
    const deletions = [...this.deletions.values()].map(({ done }) => done);
    await Promise.all([this.opened, ...deletions]);
    current.store.close();
    this.current = null;
  }

  private async deleteUntilDone(
    agentId: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    await this.opened;
    while (this.current && !signal.aborted)
      try {
        return await this.tryDelete(this.current, agentId, signal);
      } catch (error) {
        if (signal.aborted) break;
        this.logger.error(`Could not delete agent ${agentId}`, error);
        await wait(RETRY_MS, undefined, { signal }).catch(() => {});
      }
    return false;
  }

  /** Сначала чаты: без них папку агента можно найти по его id, а наоборот нет. */
  private async tryDelete(
    chats: Current,
    agentId: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    const { areProcessesEnded } = await chats.deleteAgentChats.execute(agentId);
    if (!areProcessesEnded) {
      this.logger.warn(
        `Some processes of agent ${agentId} are still running, so its folder will be deleted after a restart`,
      );
      return false;
    }
    signal.throwIfAborted();
    await this.folder.delete(agentId, signal);
    return true;
  }
}
