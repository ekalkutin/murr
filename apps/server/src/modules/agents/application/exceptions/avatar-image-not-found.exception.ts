import { AgentsErrorCode } from '@murr/contracts/server/agents';

import { NotFoundException } from '../../../../shared/kernel/index.js';

export class AvatarImageNotFound extends NotFoundException<AgentsErrorCode> {
  constructor() {
    super('Avatar image is not found', AgentsErrorCode.AvatarImageNotFound);
  }
}
