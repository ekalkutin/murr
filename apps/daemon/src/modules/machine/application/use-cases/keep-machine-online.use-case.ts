import { setTimeout as wait } from 'node:timers/promises';

import { Injectable, Logger } from '@nestjs/common';
import {
  combineLatest,
  exhaustMap,
  filter,
  fromEvent,
  interval,
  lastValueFrom,
  map,
  merge,
  Subject,
  takeUntil,
  type Observable,
} from 'rxjs';

import {
  MachineUpdateStatus,
  type MachineAgentsDto,
} from '@murr/contracts/server/machines';

import { AgentsMemory } from '../../../agents/index.js';
import { Chats, LocalClients } from '../../../chats/index.js';
import { AllowedDevices, Links } from '../../../links/index.js';
import { McpServers } from '../../../mcp/index.js';
import {
  RuntimeSessions,
  UpdateRuntimeUseCase,
  WatchRuntimesUseCase,
} from '../../../runtime/index.js';
import { KeepMurrUpdatedUseCase } from '../../../update/index.js';
import type { Machine } from '../../domain/entities/index.js';
import {
  MachineConnectedElsewhere,
  MachineNotPaired,
  MachineUnpaired,
} from '../exceptions/index.js';
import { DaemonLock, PairingStore, ServerConnection } from '../ports/index.js';

/** Чаты отвязанной машины нельзя оставить, а ключ нужен, чтобы повторить. */
const DELETION_RETRY_MS = 5_000;
const PAIRING_CHECK_INTERVAL_MS = 5_000;

@Injectable()
export class KeepMachineOnlineUseCase {
  private readonly logger = new Logger('Daemon');
  private readonly deletedAgents = new Subject<string>();

  constructor(
    private readonly pairingStore: PairingStore,
    private readonly lock: DaemonLock,
    private readonly server: ServerConnection,
    private readonly updates: KeepMurrUpdatedUseCase,
    private readonly watchRuntimes: WatchRuntimesUseCase,
    private readonly updateRuntime: UpdateRuntimeUseCase,
    private readonly runtimeSessions: RuntimeSessions,
    private readonly agents: AgentsMemory,
    private readonly mcpServers: McpServers,
    private readonly chats: Chats,
    private readonly localClients: LocalClients,
    private readonly devices: AllowedDevices,
    private readonly links: Links,
  ) {}

  public async execute(stop: AbortSignal): Promise<void> {
    let machine = await this.pairingStore.load();
    if (!machine) throw new MachineNotPaired();

    await this.lock.acquire();
    const { isUpdating } = this.updateRuntime;
    const { isRunning, isWorking } = this.runtimeSessions;
    const background = this.updates.start({
      isBusy: anyOf(isUpdating, isWorking),
      isRunning: anyOf(isUpdating, isRunning),
    });
    // Иначе перезапуск оборвал бы работу, начатую после этого.
    background.add(
      this.updates.status.subscribe((status) =>
        this.runtimeSessions.pause(status === MachineUpdateStatus.Updating),
      ),
    );
    background.add(this.watchRuntimes.start());
    try {
      await this.localClients.start();
      this.agents.open(machine.id);
      this.mcpServers.open(machine.id);
      this.chats.open(machine.id, this.lock);
      await this.openLinks(machine);
      while (machine && !stop.aborted)
        machine = await this.runUntilReplaced(machine, stop);
    } finally {
      background.unsubscribe();
      // Первыми: если остановка затянется, это не должно сойти за падение.
      this.links.close();
      await this.localClients.stop();
      await Promise.all([this.chats.close(), this.updateRuntime.stop()]);
      await this.lock.release();
    }
  }

  /** Возвращает привязку, которой заменили эту, если она есть. */
  private async runUntilReplaced(
    machine: Machine,
    stop: AbortSignal,
  ): Promise<Machine | null> {
    let isUnpaired = false;
    try {
      await this.stayConnected(machine, stop);
      if (stop.aborted) return null;
    } catch (error) {
      isUnpaired = error instanceof MachineUnpaired;
      if (!isUnpaired && !(error instanceof MachineConnectedElsewhere))
        throw error;
    }

    const current = await this.pairingStore.load();
    if (current && !isSamePairing(current, machine)) {
      // Иначе переехал только сервер.
      if (current.id !== machine.id) {
        this.agents.open(current.id);
        this.mcpServers.open(current.id);
        await this.chats.reopen(current.id, this.lock);
        await this.openLinks(current);
      }
      return current;
    }
    if (isUnpaired) {
      if (!(await this.deleteChats(stop))) return null;
      await this.pairingStore.delete(machine);
    }
    // Не подключаемся снова: две копии вытесняли бы друг друга без конца.
    this.logger.warn(
      current && !isUnpaired
        ? 'Another computer is online with a copy of this pairing. To use both, run "murr pair <code> --replace" here.'
        : 'This machine was unpaired. Pair it again to use.',
    );
    return null;
  }

  private async openLinks(machine: Machine): Promise<void> {
    const { id, key } = machine;
    this.links.open({
      id,
      publicKey: key.publicKey,
      sign: (text) => key.sign(text),
    });
    await this.devices.open(id);
  }

  /** Сервер, который забыл эту машину, о замене не скажет. */
  private watchReplacement(machine: Machine): Observable<unknown> {
    return interval(PAIRING_CHECK_INTERVAL_MS).pipe(
      exhaustMap(() => this.pairingStore.load().catch(() => null)),
      filter((current) => !!current && !isSamePairing(current, machine)),
    );
  }

  /**
   * Возвращает `false`, если daemon остановили раньше. Тогда ключ остаётся, и
   * следующий запуск снова узнает об отвязке.
   */
  private async deleteChats(stop: AbortSignal): Promise<boolean> {
    this.links.close();
    for (;;)
      try {
        await this.chats.deleteAll(this.lock);
        this.agents.forget();
        this.mcpServers.forget();
        await this.devices.forget();
        return true;
      } catch (error) {
        this.logger.error('Could not delete the chats of this machine', error);
        await wait(DELETION_RETRY_MS, undefined, { signal: stop }).catch(
          () => {},
        );
        if (stop.aborted) return false;
      }
  }

  private syncAgents(machine: Machine, list: MachineAgentsDto): void {
    const { accountId, agents, deletedAgentIds } = list;
    this.pairingStore
      .rememberAccount(machine, accountId)
      .catch((error: unknown) =>
        this.logger.warn(`Could not save the account: ${error}`),
      );
    this.agents.update(machine.id, list);
    this.chats
      .restoreAgents(
        agents
          .map(({ id }) => id)
          .filter((id) => !deletedAgentIds.includes(id)),
      )
      .catch((error: unknown) =>
        this.logger.warn(`Could not restore a deleted agent: ${error}`),
      );
    for (const id of deletedAgentIds)
      void this.chats.deleteAgent(id).then((isDeleted) => {
        if (isDeleted) this.deletedAgents.next(id);
      });
  }

  private async stayConnected(
    machine: Machine,
    stop: AbortSignal,
  ): Promise<void> {
    const connection = this.server
      .connect(machine, {
        updateStatus: this.updates.status,
        runtimes: this.watchRuntimes.runtimes,
        onAgents: (agents) => this.syncAgents(machine, agents),
        deletedAgents: this.deletedAgents,
        offers: this.agents.offers,
        onAgentsSettled: (ids) => this.agents.settle(ids),
        onUpdateRuntime: (kind) => void this.updateRuntime.execute(kind),
        onCancelRuntimeUpdate: (kind) => this.updateRuntime.cancel(kind),
        onDevices: (devices) =>
          void this.devices.update(machine.id, devices).catch(() => {}),
        answerLink: (offer) => this.links.answer(offer),
        onUnsupportedProtocol: () => this.updates.checkNow(),
      })
      .pipe(
        takeUntil(
          merge(fromEvent(stop, 'abort'), this.watchReplacement(machine)),
        ),
      );

    await lastValueFrom(connection, { defaultValue: undefined });
  }
}

const isSamePairing = (one: Machine, other: Machine): boolean =>
  one.id === other.id && one.serverUrl === other.serverUrl;

const anyOf = (...reasons: Observable<boolean>[]): Observable<boolean> =>
  combineLatest(reasons).pipe(map((values) => values.includes(true)));
