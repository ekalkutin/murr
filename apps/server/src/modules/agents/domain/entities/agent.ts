import {
  agentAvatarSchema,
  AvatarKind,
  type AgentAvatarDto,
} from '@murr/contracts/server/agents';

import {
  AccountId,
  Aggregate,
  RuntimeId,
} from '../../../../shared/kernel/index.js';
import { AgentId, AgentName } from '../value-objects/index.js';

type CreateProps = Readonly<{
  id: AgentId;
  ownerId: AccountId;
  name: AgentName;
  description: string;
  instructions: string;
  avatar: AgentAvatarDto;
  runtimeId: RuntimeId;
}>;

type UpdateProps = Readonly<{
  name: AgentName;
  description: string;
  instructions: string;
  avatar: AgentAvatarDto;
  runtimeId: RuntimeId | null;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  ownerId: string;
  name: string;
  description: string;
  instructions: string;
  avatar: unknown;
  runtimeId: string | null;
}>;

export class Agent extends Aggregate<AgentId> {
  private constructor(
    id: AgentId,
    readonly ownerId: AccountId,
    readonly name: AgentName,
    readonly description: string,
    readonly instructions: string,
    readonly avatar: AgentAvatarDto,
    /** `null`, когда машину с этим runtime отвязали. */
    readonly runtimeId: RuntimeId | null,
  ) {
    super(id);
  }

  public static create(props: CreateProps): Agent {
    return new Agent(
      props.id,
      props.ownerId,
      props.name,
      props.description,
      props.instructions,
      props.avatar,
      props.runtimeId,
    );
  }

  public static reconstitute(props: ReconstituteProps): Agent {
    return new Agent(
      new AgentId(props.id),
      new AccountId(props.ownerId),
      new AgentName(props.name),
      props.description,
      props.instructions,
      agentAvatarSchema.parse(props.avatar),
      props.runtimeId ? new RuntimeId(props.runtimeId) : null,
    );
  }

  public update(props: UpdateProps): Agent {
    return new Agent(
      this.id,
      this.ownerId,
      props.name,
      props.description,
      props.instructions,
      props.avatar,
      props.runtimeId,
    );
  }

  public hasAvatarImage(imageId: string): boolean {
    return (
      this.avatar.kind === AvatarKind.Image && this.avatar.imageId === imageId
    );
  }

  public isOwnedBy(accountId: AccountId): boolean {
    return this.ownerId.equals(accountId);
  }
}
