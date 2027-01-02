import { Injectable } from '@nestjs/common';

import type { AccountId } from '../../../../shared/kernel/index.js';
import type { AvatarImageId } from '../../domain/value-objects/index.js';
import { AvatarImageNotFound } from '../exceptions/index.js';
import { AgentRepository, AvatarImageRepository } from '../ports/index.js';

type AvatarImageFile = Readonly<{ bytes: Uint8Array; mimeType: string }>;

@Injectable()
export class GetAvatarImageUseCase {
  constructor(
    private readonly agents: AgentRepository,
    private readonly avatarImages: AvatarImageRepository,
  ) {}

  public async execute(
    accountId: AccountId,
    id: AvatarImageId,
  ): Promise<AvatarImageFile> {
    const image = await this.avatarImages.findById(id);
    if (!image) throw new AvatarImageNotFound();

    const agent = await this.agents.findById(image.agentId);
    if (!agent?.isOwnedBy(accountId)) throw new AvatarImageNotFound();

    return { bytes: image.bytes, mimeType: image.mimeType };
  }
}
