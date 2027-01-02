import { Injectable, Logger } from '@nestjs/common';

import { ChatStorage } from '../../../chats/index.js';
import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';
import {
  DaemonAlreadyRunning,
  MachineAlreadyPaired,
  MachineNotForgotten,
  PairingFailed,
  PairingUnreadable,
} from '../exceptions/index.js';
import {
  DaemonLock,
  PairingApi,
  PairingStore,
  ServerConnection,
} from '../ports/index.js';

type PairMachineParams = Readonly<{
  code: string;
  name: string;
  serverUrl: string;
  replace: boolean;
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
  ) {}

  public async execute(params: PairMachineParams): Promise<void> {
    const { code, name, serverUrl, replace } = params;

    const previous = replace
      ? await this.loadReplaced()
      : await this.pairingStore.load();
    if (previous && !replace) return this.restore(previous, params);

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
  }

  /**
   * Сервер мог забыть эту машину, например после восстановления базы из копии.
   * Тогда она возвращается с прежним номером, и чаты остаются.
   */
  private async restore(
    machine: Machine,
    { code, name, serverUrl }: PairMachineParams,
  ): Promise<void> {
    const { id, key } = machine;
    try {
      const { accountId = null } = await this.pairingApi.restore(serverUrl, {
        code,
        name,
        publicKey: key.publicKey,
        machineId: id,
        accountId: machine.accountId,
        signature: machine.signRestoration(code),
      });
      await this.pairingStore.save(
        new Machine({ id, name, serverUrl, key, accountId }),
      );
    } catch (error) {
      if (error instanceof MachineNotForgotten)
        throw new MachineAlreadyPaired(machine.name);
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
        `Could not unpair the previous machine "${machine.name}". Unpair it on the Machines page. If Murr is running, restart it.`,
      );
    }
  }
}
