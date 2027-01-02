import {
  AvatarKind,
  type AgentAvatarDto,
  type NewAgentAvatarDto,
} from '@murr/contracts/server/agents';

import { AvatarImage } from '../../domain/entities/index.js';
import type { AgentId } from '../../domain/value-objects/index.js';

/** Картинка хранится отдельно, у агента остаётся ссылка на неё. */
export const fromNewAvatar = (
  agentId: AgentId,
  avatar: NewAgentAvatarDto,
): { avatar: AgentAvatarDto; image?: AvatarImage } => {
  if (avatar.kind === AvatarKind.Generated) return { avatar };

  const bytes = Buffer.from(avatar.image, 'base64');
  const image = AvatarImage.create({ agentId, bytes });
  return { avatar: { kind: avatar.kind, imageId: image.id.value }, image };
};
