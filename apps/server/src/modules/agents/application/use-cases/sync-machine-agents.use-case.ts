import { Injectable, Logger } from '@nestjs/common';

import { AvatarKind } from '@murr/contracts/server/agents';
import type { MachineAgentsDto } from '@murr/contracts/server/machines';

import type { AccountId } from '../../../../shared/kernel/index.js';
import {
  FindMachineUseCase,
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
    private readonly findMachine: FindMachineUseCase,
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
        const agents = await this.load(id);
        if (agents) this.channel.send(id, agents);
      } catch (error) {
        this.logger.error(error);
      }
    });
    this.latest.set(id.value, current);
    await current;
    if (this.latest.get(id.value) === current) this.latest.delete(id.value);
  }

  /** `null`, если машину тем временем отвязали. */
  private async load(id: MachineId): Promise<MachineAgentsDto | null> {
    const machine = await this.findMachine.execute(id);
    if (!machine) return null;

    const agents = await this.agents.findByOwner(machine.ownerId);
    const deletions = await this.deletions.findByOwner(machine.ownerId);
    const confirmed = await this.deletions.findConfirmed(id);
    const folders = [...agents, ...deletions].flatMap((agent) => agent.folders);

    return {
      agents: agents.flatMap((agent) => {
        const runtime = machine.runtimes.find(
          (known) => agent.runtimeId && known.id.equals(agent.runtimeId),
        );
        if (!runtime) return [];
        return [
          {
            id: agent.id.value,
            name: agent.name.value,
            description: agent.description,
            instructions: agent.instructions,
            permissionMode: agent.permissionMode,
            folders: [...agent.folders],
            runtimeKind: runtime.kind,
            avatar:
              agent.avatar.kind === AvatarKind.Generated
                ? agent.avatar.toJSON()
                : null,
          },
        ];
      }),
      accountId: machine.ownerId.value,
      deletedAgentIds: deletions
        .filter(({ agentId }) => !confirmed.some((id) => id.equals(agentId)))
        .map(({ agentId }) => agentId.value),
      projectFolders: [...new Set(folders)],
    };
  }
}
