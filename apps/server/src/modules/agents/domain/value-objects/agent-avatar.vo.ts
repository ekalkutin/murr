import { z } from 'zod';

import {
  avatarColorSchema,
  avatarExpressionSchema,
  AvatarKind,
  avatarShapeSchema,
  type AvatarColor,
  type AvatarExpression,
  type AvatarShape,
} from '@murr/contracts/server/agents';

import { AvatarImageId } from './avatar-image-id.vo.js';

export class GeneratedAvatar {
  readonly kind = AvatarKind.Generated;

  constructor(
    readonly shape: AvatarShape,
    readonly expression: AvatarExpression,
    readonly color: AvatarColor,
  ) {}

  public toJSON() {
    const { kind, shape, expression, color } = this;
    return { kind, shape, expression, color };
  }
}

export class ImageAvatar {
  readonly kind = AvatarKind.Image;

  constructor(readonly imageId: AvatarImageId) {}

  public toJSON() {
    return { kind: this.kind, imageId: this.imageId.value };
  }
}

export type AgentAvatar = GeneratedAvatar | ImageAvatar;

const storedAvatarSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal(AvatarKind.Generated),
    shape: avatarShapeSchema,
    expression: avatarExpressionSchema,
    color: avatarColorSchema,
  }),
  z.object({ kind: z.literal(AvatarKind.Image), imageId: z.uuid() }),
]);

/** Читает то, что записал `toJSON()`. */
export const restoreAvatar = (stored: unknown): AgentAvatar => {
  const avatar = storedAvatarSchema.parse(stored);

  return avatar.kind === AvatarKind.Image
    ? new ImageAvatar(new AvatarImageId(avatar.imageId))
    : new GeneratedAvatar(avatar.shape, avatar.expression, avatar.color);
};
