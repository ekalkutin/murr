import { Injectable } from '@nestjs/common';
import {
  BehaviorSubject,
  filter,
  firstValueFrom,
  map,
  of,
  timeout,
} from 'rxjs';

import type { MachineAgentDto } from '@murr/contracts/server/machines';

/**
 * Агенты этой машины. Их присылает сервер, на диске они не хранятся: без сервера
 * не подключится и клиент.
 */
@Injectable()
export class KnownAgents {
  private readonly agents = new BehaviorSubject<readonly MachineAgentDto[]>([]);

  public get all(): readonly MachineAgentDto[] {
    return this.agents.value;
  }

  public replace(agents: readonly MachineAgentDto[]): void {
    this.agents.next(agents);
  }

  public find(id: string): MachineAgentDto | null {
    return this.agents.value.find((agent) => agent.id === id) ?? null;
  }

  /** Клиент мог узнать о новом агенте раньше машины, поэтому немного ждёт. */
  public waitFor(
    id: string,
    timeoutMs: number,
  ): Promise<MachineAgentDto | null> {
    return firstValueFrom(
      this.agents.pipe(
        map(() => this.find(id)),
        filter((agent) => agent !== null),
        timeout({ first: timeoutMs, with: () => of(null) }),
      ),
    );
  }
}
