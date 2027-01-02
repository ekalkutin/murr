import { AvatarKind } from '@murr/contracts/server/agents';

const { Generated } = AvatarKind;

/** Names and texts are in the messages under the same `id`. */
export const AGENT_TEMPLATES = [
  {
    id: 'reviewer',
    avatar: {
      kind: Generated,
      shape: 'squircle',
      expression: 'curieux',
      color: 'rose',
    },
  },
  {
    id: 'debugger',
    avatar: {
      kind: Generated,
      shape: 'triangle',
      expression: 'neutre',
      color: 'bleu',
    },
  },
  {
    id: 'tester',
    avatar: {
      kind: Generated,
      shape: 'hexagone',
      expression: 'surpris',
      color: 'ambre',
    },
  },
  {
    id: 'researcher',
    avatar: {
      kind: Generated,
      shape: 'goutte',
      expression: 'curieux',
      color: 'vert',
    },
  },
  {
    id: 'writer',
    avatar: {
      kind: Generated,
      shape: 'galet',
      expression: 'heureux',
      color: 'orange',
    },
  },
  {
    id: 'planner',
    avatar: {
      kind: Generated,
      shape: 'capsule',
      expression: 'attentif',
      color: 'violet',
    },
  },
] as const;
