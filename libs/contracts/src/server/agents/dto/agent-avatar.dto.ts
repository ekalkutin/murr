import { z } from 'zod';

import { AgentsLimits } from '../validation.ts';

export const AvatarKind = {
  Generated: 'generated',
  Image: 'image',
} as const;
export type AvatarKind = (typeof AvatarKind)[keyof typeof AvatarKind];

// Ids come from bloub, which draws the avatar.
const shapes = [
  'cercle',
  'galet',
  'squircle',
  'capsule',
  'triangle',
  'hexagone',
  'nuage',
  'goutte',
] as const;
const expressions = [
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
] as const;
const colors = [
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
] as const;

export const generatedAvatarSchema = z.object({
  kind: z.literal(AvatarKind.Generated),
  shape: z.enum(shapes),
  expression: z.enum(expressions),
  color: z.enum(colors),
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
