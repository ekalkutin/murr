import { DomainException } from '../../../../shared/kernel/index.js';

export class AgentNameInvalid extends DomainException<'AGENT_NAME_INVALID'> {
  constructor() {
    super('Agent name is invalid', 'AGENT_NAME_INVALID');
  }
}
