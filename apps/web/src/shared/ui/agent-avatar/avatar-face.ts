import { EXPRESSIONS, type ExpressionId, type StateId } from 'bloub-react';

import { WindowActivity } from '../../lib';

export const AvatarMood = {
  Idle: 'idle',
  Working: 'working',
  Waiting: 'waiting',
  Failed: 'failed',
  Responded: 'responded',
  Asleep: 'asleep',
} as const;
export type AvatarMood = (typeof AvatarMood)[keyof typeof AvatarMood];

export const AvatarMotion = {
  /** A picture of the agent, for example in a list of faces to choose from. */
  Still: 'still',
  /** Moves while the agent works and under the pointer. */
  Lively: 'lively',
  /** Moves all the time. */
  Always: 'always',
} as const;
export type AvatarMotion = (typeof AvatarMotion)[keyof typeof AvatarMotion];

export type AvatarFace = { state: StateId; expression: string };

const MOOD_EXPRESSIONS: Record<AvatarMood, ExpressionId | null> = {
  [AvatarMood.Idle]: null,
  [AvatarMood.Working]: 'attentif',
  [AvatarMood.Waiting]: 'curieux',
  [AvatarMood.Failed]: 'triste',
  [AvatarMood.Responded]: 'heureux',
  [AvatarMood.Asleep]: 'somnolent',
};

const HOVER_EXPRESSIONS = [
  'surpris',
  'excite',
  'attentif',
  'curieux',
] as const satisfies ExpressionId[];

const randomItem = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)]!;

/** Another one every time, so that the change is always seen. */
export const nextHoverFace = (
  resting: string,
  previous: AvatarFace | null,
): AvatarFace =>
  randomItem(
    [
      { state: 'wink' as const, expression: resting },
      ...HOVER_EXPRESSIONS.filter((expression) => expression !== resting).map(
        (expression) => ({ state: 'idle' as const, expression }),
      ),
    ].filter(
      ({ state, expression }) =>
        state !== previous?.state || expression !== previous.expression,
    ),
  );

export const nextWorkingExpression = (
  previous: ExpressionId | null,
): ExpressionId =>
  randomItem(EXPRESSIONS.filter(({ id }) => id !== previous)).id;

type FaceInput = {
  motion: AvatarMotion;
  mood: AvatarMood;
  /** The one the owner of the agent has chosen. */
  resting: string;
  workingExpression: ExpressionId | null;
  hoverFace: AvatarFace | null;
};

/**
 * The pointer changes the face only of an agent that has nothing to tell. One
 * that always moves shows the face the owner is choosing.
 */
export const avatarFace = (input: FaceInput): AvatarFace => {
  const { motion, mood, resting, workingExpression, hoverFace } = input;
  if (motion === AvatarMotion.Lively && mood === AvatarMood.Idle && hoverFace)
    return hoverFace;
  const expression =
    (mood === AvatarMood.Working ? workingExpression : null) ??
    MOOD_EXPRESSIONS[mood] ??
    resting;
  return { state: 'idle', expression };
};

type MotionInput = {
  motion: AvatarMotion;
  mood: AvatarMood;
  activity: WindowActivity;
  isOnScreen: boolean;
  isHovered: boolean;
};

/** Nothing moves where nobody sees it. */
export const isAvatarMoving = (input: MotionInput): boolean => {
  const { motion, mood, activity, isOnScreen, isHovered } = input;
  if (motion === AvatarMotion.Still) return false;
  if (!isOnScreen || activity === WindowActivity.Resting) return false;
  return (
    isHovered ||
    mood === AvatarMood.Working ||
    (motion === AvatarMotion.Always && activity === WindowActivity.Focused)
  );
};

const SMOOTH_FPS = 60;
/** Many agents can work at once, and every frame takes the processor. */
const BACKGROUND_FPS = 30;

export const avatarFps = (
  input: Pick<MotionInput, 'motion' | 'mood' | 'isHovered'>,
): number => {
  const { motion, mood, isHovered } = input;
  return motion === AvatarMotion.Lively &&
    mood === AvatarMood.Working &&
    !isHovered
    ? BACKGROUND_FPS
    : SMOOTH_FPS;
};
