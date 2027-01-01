import { Injectable } from '@nestjs/common';

import type {
  CreatedPairingCodeDto,
  CreatePairingCodeDto,
} from '@murr/contracts/server/machines';

import {
  UnitOfWork,
  WorkspaceId,
  type AccountId,
} from '../../../../shared/kernel/index.js';
import { EnsureWorkspaceMemberUseCase } from '../../../workspaces/index.js';
import {
  PAIRING_CODE_LIFETIME_MS,
  PairingCode,
} from '../../domain/entities/index.js';
import { PairingCodeRepository } from '../ports/index.js';

@Injectable()
export class CreatePairingCodeUseCase {
  constructor(
    private readonly ensureWorkspaceMember: EnsureWorkspaceMemberUseCase,
    private readonly pairingCodes: PairingCodeRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(
    accountId: AccountId,
    dto: CreatePairingCodeDto,
  ): Promise<CreatedPairingCodeDto> {
    const workspaceId = new WorkspaceId(dto.workspaceId);
    await this.ensureWorkspaceMember.execute(workspaceId, accountId);

    const code = PairingCode.create({ workspaceId, ownerId: accountId });
    await this.unitOfWork.run(async () => {
      await this.pairingCodes.deleteExpired();
      await this.pairingCodes.save(code);
    });

    return { code: code.value, expiresInMs: PAIRING_CODE_LIFETIME_MS };
  }
}
