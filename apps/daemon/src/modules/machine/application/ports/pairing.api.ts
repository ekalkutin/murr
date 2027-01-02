import type {
  PairedMachineDto,
  PairMachineDto,
  RestoreMachineDto,
} from '@murr/contracts/server/machines';

export abstract class PairingApi {
  /** Бросает `PairingUnconfirmed`, если неизвестно, привязана ли машина. */
  public abstract pair(
    serverUrl: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto>;
  /**
   * Просит сервер вспомнить машину. Бросает `MachineNotForgotten`, если он её
   * знает или вспоминать не умеет, и `MachineNotRestored`, если вернуть её нельзя.
   */
  public abstract restore(
    serverUrl: string,
    dto: RestoreMachineDto,
  ): Promise<PairedMachineDto>;
}
