import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Subscription } from 'rxjs';

import { MachineAgentsChannel } from '../../machines/index.js';
import {
  ConfirmAgentDeletedUseCase,
  RestoreAgentsUseCase,
  SyncMachineAgentsUseCase,
} from '../application/use-cases/index.js';
import { AgentId } from '../domain/value-objects/index.js';

@Injectable()
export class MachineAgentsListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MachineAgentsListener.name);
  private readonly subscription = new Subscription();

  constructor(
    private readonly channel: MachineAgentsChannel,
    private readonly syncMachineAgents: SyncMachineAgentsUseCase,
    private readonly confirmAgentDeleted: ConfirmAgentDeletedUseCase,
    private readonly restoreAgents: RestoreAgentsUseCase,
  ) {}

  public onModuleInit(): void {
    this.subscription.add(
      this.channel.connected.subscribe(
        (machineId) => void this.syncMachineAgents.syncMachine(machineId),
      ),
    );
    this.subscription.add(
      this.channel.deleted.subscribe(({ machineId, agentId }) => {
        this.confirmAgentDeleted
          .execute(new AgentId(agentId), machineId)
          .catch((error: unknown) => this.logger.error(error));
      }),
    );
    this.subscription.add(
      this.channel.offered.subscribe(({ machineId, offer }) => {
        void this.restoreAgents
          .execute(machineId, offer)
          .then((agentIds) => this.channel.settle(machineId, agentIds));
      }),
    );
  }

  public onModuleDestroy(): void {
    this.subscription.unsubscribe();
  }
}
