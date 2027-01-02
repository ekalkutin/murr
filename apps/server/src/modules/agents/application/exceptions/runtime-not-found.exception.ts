import { AgentsErrorCode } from '@murr/contracts/server/agents';

import { NotFoundException } from '../../../../shared/kernel/index.js';

export class RuntimeNotFound extends NotFoundException<AgentsErrorCode> {
  constructor() {
    super('Runtime is not found', AgentsErrorCode.RuntimeNotFound);
  }
}
