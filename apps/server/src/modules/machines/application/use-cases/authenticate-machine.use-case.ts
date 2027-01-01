import { Injectable } from '@nestjs/common';

import type { MachineId } from '../../domain/value-objects/index.js';
import { MachineRepository } from '../ports/index.js';

type AuthenticateMachineParams = Readonly<{
  id: MachineId;
  nonce: string;
  signature: string;
}>;

@Injectable()
export class AuthenticateMachineUseCase {
  constructor(private readonly machines: MachineRepository) {}

  public async execute(params: AuthenticateMachineParams): Promise<boolean> {
    const { id, nonce, signature } = params;
    const machine = await this.machines.findById(id);

    return machine?.hasSigned(nonce, signature) ?? false;
  }
}
