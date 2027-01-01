import type { Observable } from 'rxjs';

import type { Machine } from '../../domain/entities/index.js';

export abstract class ServerConnection {
  /**
   * Подключается при подписке, отключается при отписке, после обрыва
   * подключается снова. Присылает значение, когда машина появилась в сети.
   * Заканчивается только ошибкой: `MachineUnpaired` или
   * `MachineConnectedElsewhere`, если с тем же ключом подключился другой daemon.
   */
  public abstract connect(machine: Machine): Observable<void>;
  /** Отвязывает машину на сервере. Уже отвязанная машина — не ошибка. */
  public abstract unpair(machine: Machine): Promise<void>;
}
