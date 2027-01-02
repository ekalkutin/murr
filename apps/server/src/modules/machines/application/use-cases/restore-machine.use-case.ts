import { Injectable } from '@nestjs/common';

import type {
  RestoredMachineDto,
  RestoreMachineDto,
} from '@murr/contracts/server/machines';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import { Machine } from '../../domain/entities/index.js';
import {
  MachineId,
  MachinePublicKey,
} from '../../domain/value-objects/index.js';
import {
  MachineNotRestorable,
  MachineOfAnotherAccount,
  PairingCodeInvalid,
} from '../exceptions/index.js';
import { MachineRepository, PairingCodeRepository } from '../ports/index.js';

/**
 * Базу сервера могли восстановить из копии, в которой этой машины ещё нет. С
 * прежним номером к ней вернутся и чаты: они хранятся у неё. Машина, которую
 * сервер помнит, так узнаёт его новый адрес.
 */
@Injectable()
export class RestoreMachineUseCase {
  constructor(
    private readonly pairingCodes: PairingCodeRepository,
    private readonly machines: MachineRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /** После отказа код остаётся: с ним машину ещё можно привязать заново. */
  public async execute(dto: RestoreMachineDto): Promise<RestoredMachineDto> {
    const id = new MachineId(dto.machineId);
    const key = new MachinePublicKey(dto.publicKey);
    const isSigned = key.hasAskedToRestore(
      id,
      dto.code,
      dto.accountId,
      dto.signature,
    );

    return this.unitOfWork.run(async () => {
      const code = await this.pairingCodes.take(dto.code);
      await this.machines.lockById(id);
      const known = await this.machines.findById(id);
      const isKnown = isSigned && known?.publicKey.value === key.value;

      if (!code || code.isExpired) {
        // Код мог потратить прежний запрос, ответ на который не дошёл.
        if (isKnown) return toRestored(known, false);
        throw new PairingCodeInvalid();
      }
      if (!isSigned) throw new MachineNotRestorable();
      if (isKnown) {
        if (!known.isOwnedBy(code.ownerId)) throw new MachineOfAnotherAccount();
      } else {
        const isTaken =
          known ||
          (await this.machines.findByPublicKey(key)) ||
          (await this.machines.findUnpairedKey(id));
        if (isTaken) throw new MachineNotRestorable();
        if (dto.accountId !== code.ownerId.value)
          throw new MachineOfAnotherAccount();
      }

      const machine = Machine.restore(id, code.ownerId, dto.name, key);
      await this.machines.save(machine);
      return toRestored(machine, true);
    });
  }
}

const toRestored = (
  { id, ownerId, name }: Machine,
  isCodeAccepted: boolean,
): RestoredMachineDto => ({
  machineId: id.value,
  accountId: ownerId.value,
  name,
  isCodeAccepted,
});
