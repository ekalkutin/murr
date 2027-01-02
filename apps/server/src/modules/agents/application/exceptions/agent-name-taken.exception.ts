import { AgentsErrorCode } from '@murr/contracts/server/agents';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class AgentNameTaken extends ConflictException<AgentsErrorCode> {
  constructor() {
    super('Agent name is already taken', AgentsErrorCode.AgentNameTaken);
  }
}
