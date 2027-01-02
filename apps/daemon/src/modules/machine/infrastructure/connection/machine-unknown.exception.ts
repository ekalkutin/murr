import { ConnectionLost } from './connection-lost.exception.js';

/**
 * Сервер не узнал машину, но и не отвязывал её: например, его базу восстановили
 * из копии. Поэтому ничего не удаляем и пробуем снова.
 */
export class MachineUnknown extends ConnectionLost {
  constructor() {
    super(
      'The server does not know this machine, so nothing is deleted here. If its database was restored from a backup, run "murr pair <code>" with a new code to bring the machine back',
    );
  }
}
