import { Injectable } from '@nestjs/common';

import type { CreatedPairingCodeDto } from '@murr/contracts/server/machines';

import { UnitOfWork, type AccountId } from '../../../../shared/kernel/index.js';
import {
  PAIRING_CODE_LIFETIME_MS,
  PairingCode,
} from '../../domain/entities/index.js';
import { PairingCodeRepository } from '../ports/index.js';

@Injectable()
export class CreatePairingCodeUseCase {
  constructor(
    private readonly pairingCodes: PairingCodeRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(accountId: AccountId): Promise<CreatedPairingCodeDto> {
    const code = PairingCode.create({ ownerId: accountId });
    await this.unitOfWork.run(async () => {
      await this.pairingCodes.deleteExpired();
      await this.pairingCodes.save(code);
    });

    return { code: code.value, expiresInMs: PAIRING_CODE_LIFETIME_MS };
  }
}
