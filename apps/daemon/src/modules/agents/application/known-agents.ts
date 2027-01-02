import { Injectable } from '@nestjs/common';
import {
  BehaviorSubject,
  distinctUntilChanged,
  filter,
  firstValueFrom,
  map,
  of,
  timeout,
  type Observable,
} from 'rxjs';

import type { PermissionMode } from '@murr/contracts/server/agents';
import type { MachineAgentDto } from '@murr/contracts/server/machines';

/**
 * Агенты этой машины. Их присылает сервер, на диске они не хранятся: без сервера
 * не подключится и клиент.
 */
@Injectable()
export class KnownAgents {
  private readonly agents = new BehaviorSubject<readonly MachineAgentDto[]>([]);
  private folders: readonly string[] = [];

  /** Папки проектов всех агентов аккаунта, в том числе удалённых. */
  public get projectFolders(): readonly string[] {
    return this.folders;
  }

  public replace(
    agents: readonly MachineAgentDto[],
    projectFolders: readonly string[] = [],
  ): void {
    this.folders = projectFolders;
    this.agents.next(agents);
  }

  /** Сразу присылает нынешний режим, потом каждый новый. */
  public permissionModeOf(id: string): Observable<PermissionMode> {
    return this.agents.pipe(
      map(() => this.find(id)?.permissionMode),
      filter((mode) => mode !== undefined),
      distinctUntilChanged(),
    );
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
