import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import type {
  MachineAgentsDto,
  OfferAgentsDto,
} from '@murr/contracts/server/machines';

import { AgentsStore, type RememberedAgents } from './agents-store.js';
import { KnownAgents } from './known-agents.js';

/**
 * Помнит агентов между запусками: без сервера они отвечают как раньше. Сервер
 * всегда прав, поэтому по этой памяти никого не удаляют и не возвращают. Но
 * серверу, который потерял агентов, она помогает их вернуть.
 */
@Injectable()
export class AgentsMemory {
  /** Агенты, которых сервер не назвал ни живыми, ни удалёнными. */
  public readonly offers = new Subject<OfferAgentsDto>();
  private readonly logger = new Logger('Agents');
  private remembered: RememberedAgents | null = null;

  constructor(
    private readonly agents: KnownAgents,
    private readonly store: AgentsStore,
  ) {}

  public open(machineId: string): void {
    this.remembered = this.store.load(machineId);
    this.agents.replace(
      this.remembered?.agents ?? [],
      this.remembered?.projectFolders,
    );
  }

  public update(
    machineId: string,
    { accountId, agents, deletedAgentIds, projectFolders }: MachineAgentsDto,
  ): void {
    this.agents.replace(agents, projectFolders);

    const decided = new Set([
      ...agents.map(({ id }) => id),
      ...deletedAgentIds,
    ]);
    const missing = this.recall(machineId, accountId).filter(
      ({ id }) => !decided.has(id),
    );
    this.remember({ machineId, accountId, agents, projectFolders, missing });
    if (missing.length > 0) this.offers.next({ accountId, agents: missing });
  }

  /** Об этих агентах сервер решил, предлагать их больше не нужно. */
  public settle(agentIds: readonly string[]): void {
    if (!this.remembered) return;
    this.remember({
      ...this.remembered,
      missing: this.remembered.missing.filter(
        ({ id }) => !agentIds.includes(id),
      ),
    });
  }

  public forget(): void {
    this.store.delete();
    this.remembered = null;
    this.agents.replace([]);
  }

  private recall(
    machineId: string,
    accountId: string,
  ): RememberedAgents['missing'] {
    const { remembered } = this;
    return remembered?.machineId === machineId &&
      remembered.accountId === accountId
      ? [...remembered.agents, ...remembered.missing]
      : [];
  }

  private remember(remembered: RememberedAgents): void {
    this.remembered = remembered;
    try {
      this.store.save(remembered);
    } catch (error) {
      this.logger.warn(`Could not save the agents: ${error}`);
      this.dropStale();
    }
  }

  /** В прежнем файле могли остаться разрешения, которые уже отозвали. */
  private dropStale(): void {
    try {
      this.store.delete();
    } catch (error) {
      this.logger.error('The saved agents are out of date', error);
    }
  }
}
