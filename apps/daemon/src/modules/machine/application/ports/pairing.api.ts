import type {
  PairedMachineDto,
  PairMachineDto,
} from '@murr/contracts/server/machines';

export abstract class PairingApi {
  public abstract pair(
    serverUrl: string,
    dto: PairMachineDto,
  ): Promise<PairedMachineDto>;
}
