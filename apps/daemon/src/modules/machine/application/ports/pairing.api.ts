import type {
  PairedMachineDto,
  PairMachineDto,
  RestoredMachineDto,
  RestoreMachineDto,
} from '@murr/contracts/server/machines';

export abstract class PairingApi {
  /** Бросает `PairingUnconfirmed`, если неизвестно, привязана ли машина. */
  public abstract pair(
    serverUrl: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto>;
  /**
   * Просит сервер вспомнить машину или подтвердить, что он её помнит. Бросает
   * `RestorationRefused`, если он отказал, и `PairingUnconfirmed`, если не ответил.
   */
  public abstract restore(
    serverUrl: string,
    dto: RestoreMachineDto,
  ): Promise<RestoredMachineDto>;
}
