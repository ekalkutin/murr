import { AgentsErrorCode } from '@murr/contracts/server/agents';

import { DomainException } from '../../../../shared/kernel/index.js';

export class AvatarImageInvalid extends DomainException<AgentsErrorCode> {
  constructor() {
    super(
      'Avatar image must be PNG or WebP',
      AgentsErrorCode.AvatarImageInvalid,
    );
  }
}
