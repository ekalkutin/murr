import { z } from 'zod';

import { AgentsLimits } from '../validation.ts';

export const AvatarKind = {
  Generated: 'generated',
  Image: 'image',
} as const;
export type AvatarKind = (typeof AvatarKind)[keyof typeof AvatarKind];

// Ids come from bloub, which draws the avatar.
export const avatarShapeSchema = z.enum([
  'cercle',
  'galet',
  'squircle',
  'capsule',
  'triangle',
  'hexagone',
  'nuage',
  'goutte',
]);
export type AvatarShape = z.infer<typeof avatarShapeSchema>;

export const avatarExpressionSchema = z.enum([
  'neutre',
  'attentif',
  'surpris',
  'excite',
  'heureux',
  'hilare',
  'colere',
  'triste',
  'effraye',
  'mefiant',
  'confus',
  'curieux',
  'fier',
  'timide',
  'blase',
  'somnolent',
]);
export type AvatarExpression = z.infer<typeof avatarExpressionSchema>;

export const avatarColorSchema = z.enum([
  'rouge',
  'orange',
  'ambre',
  'vert',
  'turquoise',
  'bleu',
  'violet',
  'rose',
  'brun',
  'gris',
]);
export type AvatarColor = z.infer<typeof avatarColorSchema>;

export const generatedAvatarSchema = z.object({
  kind: z.literal(AvatarKind.Generated),
  shape: avatarShapeSchema,
  expression: avatarExpressionSchema,
  color: avatarColorSchema,
});
export type GeneratedAvatarDto = z.infer<typeof generatedAvatarSchema>;

export const agentAvatarSchema = z.discriminatedUnion('kind', [
  generatedAvatarSchema,
  z.object({ kind: z.literal(AvatarKind.Image), imageId: z.uuid() }),
]);
export type AgentAvatarDto = z.infer<typeof agentAvatarSchema>;

const base64Length = (bytes: number) => Math.ceil(bytes / 3) * 4;

export const newAgentAvatarSchema = z.discriminatedUnion('kind', [
  generatedAvatarSchema,
  z.object({
    kind: z.literal(AvatarKind.Image),
    /** PNG or WebP in Base64. */
    image: z.base64().max(base64Length(AgentsLimits.avatarImageMaxBytes)),
  }),
]);
export type NewAgentAvatarDto = z.infer<typeof newAgentAvatarSchema>;
