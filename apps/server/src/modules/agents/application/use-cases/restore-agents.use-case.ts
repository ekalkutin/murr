import { Injectable, Logger } from '@nestjs/common';

import type {
  MachineAgentDto,
  OfferAgentsDto,
} from '@murr/contracts/server/machines';

import {
  UnitOfWork,
  type AccountId,
  type RuntimeId,
} from '../../../../shared/kernel/index.js';
import { FindMachineUseCase, type MachineId } from '../../../machines/index.js';
import { Agent } from '../../domain/entities/index.js';
import {
  AgentId,
  AgentName,
  GeneratedAvatar,
} from '../../domain/value-objects/index.js';
import { AgentDeletionRepository, AgentRepository } from '../ports/index.js';

import { SyncMachineAgentsUseCase } from './sync-machine-agents.use-case.js';

/** Картинку машина не хранит. */
const UNKNOWN_AVATAR = new GeneratedAvatar('cercle', 'neutre', 'gris');

/**
 * Базу сервера могли восстановить из копии, в которой части агентов ещё нет.
 * Машина их помнит, и с прежними номерами продолжатся и их чаты.
 */
@Injectable()
export class RestoreAgentsUseCase {
  private readonly logger = new Logger(RestoreAgentsUseCase.name);

  constructor(
    private readonly agents: AgentRepository,
    private readonly deletions: AgentDeletionRepository,
    private readonly findMachine: FindMachineUseCase,
    private readonly unitOfWork: UnitOfWork,
    private readonly syncMachineAgents: SyncMachineAgentsUseCase,
  ) {}

  /** Возвращает номера агентов, о которых решение принято. Ошибок не бросает. */
  public async execute(
    machineId: MachineId,
    { accountId, agents }: OfferAgentsDto,
  ): Promise<string[]> {
    const settled: string[] = [];
    let isAnyRestored = false;
    try {
      const machine = await this.findMachine.execute(machineId);
      if (!machine) return [];
      if (machine.ownerId.value !== accountId)
        return agents.map(({ id }) => id);

      for (const agent of agents) {
        const runtime = machine.runtimes.find(
          ({ kind }) => kind === agent.runtimeKind,
        );
        if (!runtime) continue;
        try {
          if (await this.restore(machine.ownerId, runtime.id, agent))
            isAnyRestored = true;
          settled.push(agent.id);
        } catch (error) {
          this.logger.error(error);
        }
      }
      // На новый список машина снова ответит агентами, которых не вернули.
      if (isAnyRestored) await this.syncMachineAgents.execute(machine.ownerId);
    } catch (error) {
      this.logger.error(error);
    }
    return settled;
  }

  private async restore(
    ownerId: AccountId,
    runtimeId: RuntimeId,
    dto: MachineAgentDto,
  ): Promise<boolean> {
    const id = new AgentId(dto.id);
    const isRestored = await this.unitOfWork.run(async () => {
      await this.agents.lockByOwner(ownerId);
      if (!(await this.isLost(id))) return false;

      const { avatar } = dto;
      await this.agents.add(
        Agent.restore(id, {
          ownerId,
          name: await this.findFreeName(ownerId, new AgentName(dto.name)),
          description: dto.description,
          instructions: dto.instructions,
          avatar: avatar
            ? new GeneratedAvatar(avatar.shape, avatar.expression, avatar.color)
            : UNKNOWN_AVATAR,
          permissionMode: dto.permissionMode,
          folders: dto.folders,
          runtimeId,
        }),
      );
      return true;
    });
    if (isRestored)
      this.logger.log(`Agent ${dto.id} came back from its machine`);
    return isRestored;
  }

  /**
   * Агента, который есть у кого угодно или удалён, машина вернуть не может.
   *
   * Если копия базы старше и самого агента, и записи о его удалении, а машина об
   * удалении не слышала, отличить его от потерянного нельзя. Тогда он вернётся:
   * так решил владелец, лишнего агента удалят ещё раз.
   */
  private async isLost(id: AgentId): Promise<boolean> {
    return !(await this.agents.findById(id)) && !(await this.deletions.has(id));
  }

  /** После восстановления базы имя мог занять новый агент. */
  private async findFreeName(
    ownerId: AccountId,
    name: AgentName,
  ): Promise<AgentName> {
    let free = name;
    for (let number = 2; await this.agents.findByName(ownerId, free); number++)
      free = name.withNumber(number);
    return free;
  }
}
