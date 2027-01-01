import type {
  PairedMachineDto,
  PairMachineDto,
} from '@murr/contracts/server/machines';

export abstract class PairingApi {
  /** Бросает `PairingUnconfirmed`, если неизвестно, привязана ли машина. */
  public abstract pair(
    serverUrl: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto>;
}
