import { DaemonException } from '../../../../shared/daemon.exception.js';

/** Сервер мог привязать машину, но его ответ не дошёл. */
export class PairingUnconfirmed extends DaemonException {
  constructor(serverUrl: string, options?: ErrorOptions) {
    super(
      `No answer from ${serverUrl}. Before trying again, check the Machines page: if this machine is there, unpair it.`,
      options,
    );
  }
}
