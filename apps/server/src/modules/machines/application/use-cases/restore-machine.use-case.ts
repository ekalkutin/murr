import { Injectable } from '@nestjs/common';

import type {
  PairedMachineDto,
  RestoreMachineDto,
} from '@murr/contracts/server/machines';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import { Machine } from '../../domain/entities/index.js';
import {
  MachineId,
  MachinePublicKey,
} from '../../domain/value-objects/index.js';
import {
  MachineAlreadyPaired,
  MachineNotRestorable,
  MachineOfAnotherAccount,
  PairingCodeInvalid,
} from '../exceptions/index.js';
import { MachineRepository, PairingCodeRepository } from '../ports/index.js';

/**
 * Базу сервера могли восстановить из копии, в которой этой машины ещё нет. С
 * прежним номером к ней вернутся и чаты: они хранятся у неё.
 */
@Injectable()
export class RestoreMachineUseCase {
  constructor(
    private readonly pairingCodes: PairingCodeRepository,
    private readonly machines: MachineRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /** После отказа код остаётся: с ним машину ещё можно привязать заново. */
  public async execute(dto: RestoreMachineDto): Promise<PairedMachineDto> {
    const id = new MachineId(dto.machineId);
    const key = new MachinePublicKey(dto.publicKey);

    return this.unitOfWork.run(async () => {
      const code = await this.pairingCodes.take(dto.code);
      if (!code || code.isExpired) throw new PairingCodeInvalid();
      if (!key.hasAskedToRestore(id, dto.code, dto.signature))
        throw new MachineNotRestorable();

      await this.machines.lockById(id);
      const known = await this.machines.findById(id);
      if (known?.publicKey.value === key.value && known.isOwnedBy(code.ownerId))
        throw new MachineAlreadyPaired();

      const isTaken =
        known ||
        (await this.machines.findByPublicKey(key)) ||
        (await this.machines.findUnpairedKey(id));
      if (isTaken) throw new MachineNotRestorable();
      if (dto.accountId !== code.ownerId.value)
        throw new MachineOfAnotherAccount();

      await this.machines.save(
        Machine.restore(id, code.ownerId, dto.name, key),
      );
      return { machineId: id.value, accountId: code.ownerId.value };
    });
  }
}
