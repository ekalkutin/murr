import { Injectable } from '@nestjs/common';

import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';
import { MachineAlreadyPaired } from '../exceptions/index.js';
import { PairingApi, PairingStore } from '../ports/index.js';

type PairMachineParams = Readonly<{
  code: string;
  name: string;
  serverUrl: string;
  replace: boolean;
}>;

@Injectable()
export class PairMachineUseCase {
  constructor(
    private readonly pairingStore: PairingStore,
    private readonly pairingApi: PairingApi,
  ) {}

  public async execute(params: PairMachineParams): Promise<Machine> {
    const { code, name, serverUrl, replace } = params;

    const paired = await this.pairingStore.load();
    if (paired && !replace) throw new MachineAlreadyPaired(paired.name);

    const key = MachineKey.generate();
    const { machineId } = await this.pairingApi.pair(serverUrl, {
      code,
      name,
      publicKey: key.publicKey,
    });

    const machine = new Machine({ id: machineId, name, serverUrl, key });
    await this.pairingStore.save(machine);
    return machine;
  }
}
