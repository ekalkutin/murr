import {
  AvatarKind,
  type AgentAvatarDto,
  type NewAgentAvatarDto,
} from '@murr/contracts/server/agents';

import { AvatarImage } from '../../domain/entities/index.js';
import {
  GeneratedAvatar,
  type AgentAvatar,
} from '../../domain/value-objects/index.js';

export const fromNewAvatarDto = (
  dto: NewAgentAvatarDto,
): GeneratedAvatar | AvatarImage =>
  dto.kind === AvatarKind.Generated
    ? new GeneratedAvatar(dto.shape, dto.expression, dto.color)
    : AvatarImage.create(Buffer.from(dto.image, 'base64'));

export const toAvatarDto = (avatar: AgentAvatar): AgentAvatarDto => {
  if (avatar.kind === AvatarKind.Image)
    return { kind: avatar.kind, imageId: avatar.imageId.value };

  const { kind, shape, expression, color } = avatar;
  return { kind, shape, expression, color };
};
