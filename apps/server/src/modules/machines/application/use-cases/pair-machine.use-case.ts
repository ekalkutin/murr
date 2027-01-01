import { Injectable } from '@nestjs/common';

import type {
  PairedMachineDto,
  PairMachineDto,
} from '@murr/contracts/server/machines';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import { Machine } from '../../domain/entities/index.js';
import { PairingCodeInvalid } from '../exceptions/index.js';
import { MachineRepository, PairingCodeRepository } from '../ports/index.js';

@Injectable()
export class PairMachineUseCase {
  constructor(
    private readonly pairingCodes: PairingCodeRepository,
    private readonly machines: MachineRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(dto: PairMachineDto): Promise<PairedMachineDto> {
    const { code, name, publicKey } = dto;

    return this.unitOfWork.run(async () => {
      const pairingCode = await this.pairingCodes.take(code);
      if (!pairingCode || pairingCode.isExpired) throw new PairingCodeInvalid();

      const { workspaceId, ownerId } = pairingCode;
      const machine = Machine.create({ workspaceId, ownerId, name, publicKey });
      await this.machines.save(machine);

      return { machineId: machine.id.value };
    });
  }
}
