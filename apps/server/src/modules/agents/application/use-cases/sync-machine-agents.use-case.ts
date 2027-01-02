import { Injectable, Logger } from '@nestjs/common';

import type { MachineAgentsDto } from '@murr/contracts/server/machines';

import type { AccountId } from '../../../../shared/kernel/index.js';
import {
  FindMachineRuntimesUseCase,
  FindOwnerMachinesUseCase,
  MachineAgentsChannel,
  type MachineId,
} from '../../../machines/index.js';
import { AgentDeletionRepository, AgentRepository } from '../ports/index.js';

/** Сообщает машинам, какие агенты на них работают и каких удалили. */
@Injectable()
export class SyncMachineAgentsUseCase {
  private readonly logger = new Logger(SyncMachineAgentsUseCase.name);
  private readonly latest = new Map<string, Promise<void>>();

  constructor(
    private readonly agents: AgentRepository,
    private readonly deletions: AgentDeletionRepository,
    private readonly findMachineRuntimes: FindMachineRuntimesUseCase,
    private readonly findOwnerMachines: FindOwnerMachinesUseCase,
    private readonly channel: MachineAgentsChannel,
  ) {}

  /**
   * Ошибок не бросает: агент уже сохранён, а машина получит список при следующем
   * изменении или подключении.
   */
  public async execute(accountId: AccountId): Promise<void> {
    try {
      const machineIds = await this.findOwnerMachines.execute(accountId);
      await Promise.all(machineIds.map((id) => this.syncMachine(id)));
    } catch (error) {
      this.logger.error(error);
    }
  }

  /** По очереди: иначе старый список мог бы прийти после нового. */
  public async syncMachine(id: MachineId): Promise<void> {
    const previous = this.latest.get(id.value) ?? Promise.resolve();
    const current = previous.then(async () => {
      try {
        this.channel.send(id, await this.load(id));
      } catch (error) {
        this.logger.error(error);
      }
    });
    this.latest.set(id.value, current);
    await current;
    if (this.latest.get(id.value) === current) this.latest.delete(id.value);
  }

  private async load(id: MachineId): Promise<MachineAgentsDto> {
    const runtimes = await this.findMachineRuntimes.execute(id);
    const agents = await this.agents.findByRuntimes(
      runtimes.map((runtime) => runtime.id),
    );
    const deleted = await this.deletions.findByMachine(id);

    return {
      agents: agents.flatMap((agent) => {
        const runtime = runtimes.find(
          (known) => agent.runtimeId && known.id.equals(agent.runtimeId),
        );
        if (!runtime) return [];
        return [
          {
            id: agent.id.value,
            name: agent.name.value,
            instructions: agent.instructions,
            permissionMode: agent.permissionMode,
            folders: [...agent.folders],
            runtimeKind: runtime.kind,
          },
        ];
      }),
      deletedAgentIds: deleted.map(({ value }) => value),
    };
  }
}
