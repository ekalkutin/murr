import { agentSchema, PermissionMode } from '@murr/contracts/server/agents';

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

const { permissionMode: permissionModeSchema, folders: foldersSchema } =
  agentSchema.shape;

type CreateProps = Readonly<{
  ownerId: AccountId;
  name: AgentName;
  description: string;
  instructions: string;
  avatar: GeneratedAvatar | AvatarImage;
  permissionMode?: PermissionMode;
  folders?: readonly string[];
  runtimeId: RuntimeId;
}>;

type UpdateProps = Readonly<{
  name: AgentName;
  description: string;
  instructions: string;
  avatar: AgentAvatar | AvatarImage;
  /** Без них остаются прежние. */
  permissionMode?: PermissionMode;
  folders?: readonly string[];
  runtimeId: RuntimeId | null;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  ownerId: string;
  name: string;
  description: string;
  instructions: string;
  avatar: unknown;
  permissionMode: string;
  folders: unknown;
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
    readonly permissionMode: PermissionMode,
    /** Папки на машине, с которыми агент работает кроме своей. */
    readonly folders: readonly string[],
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
      props.permissionMode ?? PermissionMode.Ask,
      props.folders ?? [],
      props.runtimeId,
    );
  }

  /** Агент, которого сервер потерял, с его прежним номером. */
  public static restore(
    id: AgentId,
    { permissionMode, folders, ...props }: Required<CreateProps>,
  ): Agent {
    return new Agent(
      id,
      props.ownerId,
      props.name,
      props.description,
      props.instructions,
      props.avatar,
      permissionMode,
      folders,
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
      permissionModeSchema.parse(props.permissionMode),
      foldersSchema.parse(props.folders),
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
      props.permissionMode ?? this.permissionMode,
      props.folders ?? this.folders,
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
