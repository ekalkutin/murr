import { hostname } from 'node:os';

import { Injectable, Logger } from '@nestjs/common';

import { DEFAULT_SERVER_URL } from '@murr/contracts/server/address';

import { AgentsMemory } from '../../../agents/index.js';
import { ChatStorage } from '../../../chats/index.js';
import { McpServers } from '../../../mcp/index.js';
import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';
import {
  DaemonAlreadyRunning,
  MachineNotRestored,
  PairingFailed,
  PairingUnconfirmed,
  PairingUnreadable,
  RestorationRefused,
} from '../exceptions/index.js';
import {
  DaemonLock,
  PairingApi,
  PairingStore,
  ServerConnection,
} from '../ports/index.js';

type PairMachineParams = Readonly<{
  code: string;
  /** Если не задано, остаётся прежнее. */
  name: string | null;
  /** Если не задан, остаётся прежний сервер. */
  serverUrl: string | null;
  replace: boolean;
}>;

type PairedMachine = Readonly<{
  machine: Machine;
  /** `false`, если сервер узнал машину по ключу, а код ему не подошёл. */
  isCodeAccepted: boolean;
}>;

@Injectable()
export class PairMachineUseCase {
  private readonly logger = new Logger('Pairing');

  constructor(
    private readonly pairingStore: PairingStore,
    private readonly pairingApi: PairingApi,
    private readonly server: ServerConnection,
    private readonly lock: DaemonLock,
    private readonly chats: ChatStorage,
    private readonly agents: AgentsMemory,
    private readonly mcpServers: McpServers,
  ) {}

  public async execute(params: PairMachineParams): Promise<PairedMachine> {
    const { code, replace } = params;

    const previous = replace
      ? await this.loadReplaced()
      : await this.pairingStore.load();
    const name = params.name ?? previous?.name ?? hostname();
    const serverUrl =
      params.serverUrl ?? previous?.serverUrl ?? DEFAULT_SERVER_URL;
    if (previous && !replace)
      return this.restore(previous, { code, name, serverUrl });

    const key = MachineKey.generate();
    const { machineId, accountId = null } = await this.pairingApi.pair(
      serverUrl,
      { code, name, publicKey: key.publicKey },
    );

    const machine = new Machine({
      id: machineId,
      name,
      serverUrl,
      key,
      accountId,
    });
    await this.saveOrUnpair(machine);
    // Только после сохранения: отвязанный daemon сразу ищет новую привязку.
    if (previous) await this.unpairReplaced(previous);
    if (replace) await this.deleteChats();
    return { machine, isCodeAccepted: true };
  }

  /**
   * Сервер мог забыть эту машину, например после восстановления базы из копии.
   * Тогда она возвращается с прежним номером, и чаты остаются. Если сервер её
   * помнит, здесь меняется только его адрес.
   */
  private async restore(
    machine: Machine,
    {
      code,
      name,
      serverUrl,
    }: Readonly<{
      code: string;
      name: string;
      serverUrl: string;
    }>,
  ): Promise<PairedMachine> {
    const { id, key } = machine;
    try {
      const answer = await this.pairingApi.restore(serverUrl, {
        code,
        name,
        publicKey: key.publicKey,
        machineId: id,
        accountId: machine.accountId,
        signature: machine.signRestoration(code),
      });
      const restored = new Machine({
        id,
        name: answer.name,
        serverUrl,
        key,
        accountId: answer.accountId ?? null,
      });
      await this.pairingStore.save(restored);
      return { machine: restored, isCodeAccepted: answer.isCodeAccepted };
    } catch (error) {
      if (error instanceof RestorationRefused)
        throw new MachineNotRestored(machine, error.refusal, this.chats.path);
      // Отвязывать машину, как после первой привязки, нельзя: это удалит чаты.
      if (error instanceof PairingUnconfirmed)
        throw new PairingFailed(
          `no answer from ${serverUrl}. Run the same command again, do not unpair the machine`,
          { cause: error },
        );
      throw error;
    }
  }

  private async loadReplaced(): Promise<Machine | null> {
    try {
      return await this.pairingStore.load();
    } catch (error) {
      if (!(error instanceof PairingUnreadable)) throw error;

      this.logger.warn(
        'The previous pairing is damaged. If the old machine is still on the Machines page, unpair it there.',
      );
      return null;
    }
  }

  /**
   * Работающий daemon удалит чаты сам, когда узнает об отвязке. Если не удалить
   * сейчас, это сделает следующий запуск: номер машины в них уже другой.
   */
  private async deleteChats(): Promise<void> {
    try {
      await this.lock.acquire();
    } catch (error) {
      if (error instanceof DaemonAlreadyRunning) return;
      this.logger.warn(error instanceof Error ? error.message : error);
      return;
    }
    try {
      this.chats.delete(this.lock);
      this.agents.forget();
      this.mcpServers.forget();
    } catch (error) {
      this.logger.warn(
        `The chats of the previous pairing will be deleted when Murr starts: ${error instanceof Error ? error.message : error}`,
      );
    } finally {
      await this.lock.release();
    }
  }

  /** Без сохранённого ключа машина осталась бы на сервере навсегда. */
  private async saveOrUnpair(machine: Machine): Promise<void> {
    try {
      await this.pairingStore.save(machine);
    } catch (error) {
      await this.unpairUnsaved(machine);

      const reason = error instanceof Error ? error.message : String(error);
      throw new PairingFailed(`the pairing was not saved, ${reason}`, {
        cause: error,
      });
    }
  }

  private async unpairUnsaved(machine: Machine): Promise<void> {
    try {
      await this.server.unpair(machine);
    } catch {
      this.logger.warn(
        `Could not undo the pairing. Unpair "${machine.name}" on the Machines page.`,
      );
    }
  }

  private async unpairReplaced(machine: Machine): Promise<void> {
    try {
      await this.server.unpair(machine);
    } catch {
      this.logger.warn(
        `Could not unpair the previous machine "${machine.name}". Unpair it on the Machines page.`,
      );
    }
  }
}
