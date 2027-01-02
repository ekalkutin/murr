import type { BehaviorSubject, Observable } from 'rxjs';

import type {
  MachineAgentsDto,
  MachineUpdateStatus,
  OfferAgentsDto,
  ReportedRuntimeDto,
  RuntimeKind,
} from '@murr/contracts/server/machines';

import type { Machine } from '../../domain/entities/index.js';

export type ConnectOptions = Readonly<{
  /** Сервер узнаёт о каждом изменении. */
  updateStatus: BehaviorSubject<MachineUpdateStatus | null>;
  /** Последнее значение сервер получает при каждом подключении. */
  runtimes: Observable<ReportedRuntimeDto[]>;
  /** Приходит при каждом подключении и после каждого изменения. */
  onAgents: (agents: MachineAgentsDto) => void;
  /** Id агентов, от которых на машине ничего не осталось. */
  deletedAgents: Observable<string>;
  /** Агенты, которых сервер, возможно, потерял. */
  offers: Observable<OfferAgentsDto>;
  /** Об этих предложенных агентах сервер решил. */
  onAgentsSettled: (agentIds: string[]) => void;
  /** Пользователь попросил обновить или установить runtime. */
  onUpdateRuntime: (kind: RuntimeKind) => void;
  /** Пользователь передумал, пока обновление ждёт агентов. */
  onCancelRuntimeUpdate: (kind: RuntimeKind) => void;
  /** Сервер говорит на другой версии протокола. */
  onUnsupportedProtocol: () => void;
}>;

export abstract class ServerConnection {
  /**
   * Подключается при подписке, отключается при отписке, после обрыва
   * подключается снова. Присылает значение, когда машина появилась в сети.
   * Заканчивается только ошибкой: `MachineUnpaired` или
   * `MachineConnectedElsewhere`, если с тем же ключом подключился другой daemon.
   */
  public abstract connect(
    machine: Machine,
    options: ConnectOptions,
  ): Observable<void>;
  /** Отвязывает машину на сервере. Уже отвязанная машина — не ошибка. */
  public abstract unpair(machine: Machine): Promise<void>;
}
