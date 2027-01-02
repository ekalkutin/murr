import { Injectable } from '@nestjs/common';

import type { AccountId } from '../../../../shared/kernel/index.js';
import type { AvatarImageId } from '../../domain/value-objects/index.js';
import { AvatarImageNotFound } from '../exceptions/index.js';
import { AgentRepository } from '../ports/index.js';

type AvatarImageFile = Readonly<{ bytes: Uint8Array; mimeType: string }>;

@Injectable()
export class GetAvatarImageUseCase {
  constructor(private readonly agents: AgentRepository) {}

  public async execute(
    accountId: AccountId,
    id: AvatarImageId,
  ): Promise<AvatarImageFile> {
    const image = await this.agents.findAvatarImage(accountId, id);
    if (!image) throw new AvatarImageNotFound();

    return { bytes: image.bytes, mimeType: image.mimeType };
  }
}
