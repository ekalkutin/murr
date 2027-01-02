import {
  AccountId,
  Aggregate,
  RuntimeId,
} from '../../../../shared/kernel/index.js';
import {
  AgentId,
  AgentName,
  ImageAvatar,
  restoreAvatar,
  type AgentAvatar,
  type AvatarImageId,
  type GeneratedAvatar,
} from '../value-objects/index.js';

import { AvatarImage } from './avatar-image.js';

type CreateProps = Readonly<{
  ownerId: AccountId;
  name: AgentName;
  description: string;
  instructions: string;
  avatar: GeneratedAvatar | AvatarImage;
  runtimeId: RuntimeId;
}>;

type UpdateProps = Readonly<{
  name: AgentName;
  description: string;
  instructions: string;
  avatar: AgentAvatar | AvatarImage;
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
  readonly avatar: AgentAvatar;
  /** Только что загруженная картинка. Сохранённую вместе с агентом не читаем. */
  readonly newAvatarImage: AvatarImage | null;

  private constructor(
    id: AgentId,
    readonly ownerId: AccountId,
    readonly name: AgentName,
    readonly description: string,
    readonly instructions: string,
    avatar: AgentAvatar | AvatarImage,
    /** `null`, когда машину с этим runtime отвязали. */
    readonly runtimeId: RuntimeId | null,
  ) {
    super(id);
    const isNewImage = avatar instanceof AvatarImage;
    this.avatar = isNewImage ? new ImageAvatar(avatar.id) : avatar;
    this.newAvatarImage = isNewImage ? avatar : null;
  }

  public static create(props: CreateProps): Agent {
    return new Agent(
      new AgentId(),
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
      restoreAvatar(props.avatar),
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

  public hasAvatarImage(imageId: AvatarImageId): boolean {
    return (
      this.avatar instanceof ImageAvatar && this.avatar.imageId.equals(imageId)
    );
  }

  public isOwnedBy(accountId: AccountId): boolean {
    return this.ownerId.equals(accountId);
  }
}
