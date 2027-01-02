import { COLOR_BY_ID } from 'bloub-react';

import {
  AvatarKind,
  generatedAvatarSchema,
  type GeneratedAvatarDto,
} from '@murr/contracts/server/agents';

export type AvatarFace = Pick<GeneratedAvatarDto, 'shape' | 'expression'>;

export const AVATAR_FACES: AvatarFace[] = [
  { shape: 'cercle', expression: 'attentif' },
  { shape: 'squircle', expression: 'curieux' },
  { shape: 'triangle', expression: 'neutre' },
  { shape: 'hexagone', expression: 'surpris' },
  { shape: 'galet', expression: 'heureux' },
  { shape: 'nuage', expression: 'timide' },
  { shape: 'capsule', expression: 'attentif' },
  { shape: 'goutte', expression: 'curieux' },
  { shape: 'squircle', expression: 'mefiant' },
  { shape: 'hexagone', expression: 'hilare' },
  { shape: 'cercle', expression: 'somnolent' },
];

export const AVATAR_COLORS = generatedAvatarSchema.shape.color.options.map(
  (id) => ({ id, hex: COLOR_BY_ID.get(id)?.hex }),
);

const randomItem = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)]!;

export const randomAvatar = (): GeneratedAvatarDto => ({
  kind: AvatarKind.Generated,
  ...randomItem(AVATAR_FACES),
  color: randomItem(AVATAR_COLORS).id,
});
